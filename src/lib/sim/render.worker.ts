// Draws one shard of a picture off the main thread: its share of the hops, collected as light. The page adds the
// shards together. While a preview builds up it also sends its light so far, every so often.
import { accumulate, createCanvas, fitView, startOrbit } from "./attractor";
import type { Recipe } from "./recipe";

export interface RenderRequest {
  recipe: Recipe;
  width: number;
  height: number;
  /** this shard's share of the hops */
  iterations: number;
  /** which slice of the picture's work this is, so each shard starts from a different point */
  shard: number;
  /** send the light so far while drawing (for a live preview), not only at the end */
  snapshots: boolean;
}

export type RenderMessage =
  | { type: "snapshot"; data: Float32Array; progress: number }
  | { type: "done"; data: Float32Array };

const CHUNK = 500_000;
const SNAPSHOT_EVERY_MS = 300;

self.onmessage = (event: MessageEvent<RenderRequest>) => {
  const { recipe, width, height, iterations, shard, snapshots } = event.data;
  const canvas = createCanvas(width, height);
  const view = fitView(recipe, width, height);
  const orbit = startOrbit(recipe, shard);

  let drawn = 0;
  let lastSent = performance.now();
  while (drawn < iterations) {
    const count = Math.min(CHUNK, iterations - drawn);
    accumulate(canvas, recipe, view, orbit, count);
    drawn += count;
    if (drawn < iterations && performance.now() - lastSent > SNAPSHOT_EVERY_MS) {
      lastSent = performance.now();
      if (snapshots) {
        const data = canvas.data.slice();
        self.postMessage(
          { type: "snapshot", data, progress: drawn / iterations } satisfies RenderMessage,
          {
            transfer: [data.buffer],
          },
        );
      } else {
        // no light to send, but the page still wants to know how far along it is
        self.postMessage({
          type: "snapshot",
          data: new Float32Array(0),
          progress: drawn / iterations,
        } satisfies RenderMessage);
      }
    }
  }
  self.postMessage({ type: "done", data: canvas.data } satisfies RenderMessage, {
    transfer: [canvas.data.buffer],
  });
};
