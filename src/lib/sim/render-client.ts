import { type Canvas, mergeCanvases, toPixels } from "./attractor";
import type { Recipe } from "./recipe";
import type { RenderMessage, RenderRequest } from "./render.worker";
// inlined into the page, so the whole app can be one HTML file
import RenderWorker from "./render.worker?worker&inline";

/** Every picture is drawn as this many shards, each by its own worker, so it draws about this many times faster.
 * It's fixed, not "however many cores there are", so a recipe draws the same picture on any machine. */
const SHARDS = 4;

/** A render in progress. */
export interface Render {
  /** stops it and frees the workers */
  cancel: () => void;
  /** resolves with the final pixels, or never if cancelled */
  finished: Promise<Uint8ClampedArray>;
}

export interface RenderOptions {
  recipe: Recipe;
  width: number;
  height: number;
  /** how many hops of the orbit to draw in all, across the shards */
  iterations: number;
  /** also send pictures while it builds up (progress 0 to 1), not just progress numbers */
  live: boolean;
}

/** Draws a recipe in workers. `onFrame` gets the picture as it builds up when `live`; `onProgress` gets how far along it is. */
export function startRender(
  options: RenderOptions,
  onFrame: (pixels: Uint8ClampedArray, progress: number) => void,
  onProgress?: (progress: number) => void,
): Render {
  const { recipe, width, height, iterations, live } = options;
  const workers = Array.from({ length: SHARDS }, () => new RenderWorker());
  const latest: (Float32Array | undefined)[] = Array(SHARDS).fill(undefined);
  const progress: number[] = Array(SHARDS).fill(0);
  let finishedCount = 0;

  const merge = (): Uint8ClampedArray | undefined => {
    const parts = latest.filter((d): d is Float32Array => !!d && d.length > 0);
    if (parts.length === 0) return undefined;
    const canvas = mergeCanvases(parts.map((data): Canvas => ({ width, height, data })));
    const pixels = new Uint8ClampedArray(width * height * 4);
    toPixels(canvas, recipe, pixels);
    return pixels;
  };
  const overall = () => progress.reduce((a, b) => a + b, 0) / SHARDS;

  const finished = new Promise<Uint8ClampedArray>((resolve, reject) => {
    workers.forEach((worker, shard) => {
      worker.onmessage = (event: MessageEvent<RenderMessage>) => {
        const message = event.data;
        if (message.type === "snapshot") {
          progress[shard] = message.progress;
          if (message.data.length > 0) latest[shard] = message.data;
          onProgress?.(overall());
          if (live) {
            const pixels = merge();
            if (pixels) onFrame(pixels, overall());
          }
        } else {
          worker.terminate();
          progress[shard] = 1;
          latest[shard] = message.data;
          finishedCount++;
          onProgress?.(overall());
          if (finishedCount === SHARDS) {
            const pixels = merge() as Uint8ClampedArray;
            onFrame(pixels, 1);
            resolve(pixels);
          }
        }
      };
      worker.onerror = (error) => {
        for (const w of workers) w.terminate();
        reject(new Error(error.message || "The render failed"));
      };
      worker.postMessage({
        recipe,
        width,
        height,
        iterations: Math.ceil(iterations / SHARDS),
        shard,
        snapshots: live,
      } satisfies RenderRequest);
    });
  });
  return {
    cancel: () => {
      for (const w of workers) w.terminate();
    },
    finished,
  };
}
