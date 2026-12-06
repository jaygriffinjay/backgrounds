import { composeLook, drawBackdrop } from "../compose";
import type { Look } from "../look";
import { fitsOnGpu, getGpu, renderStillGpu } from "./gpu";
import type { Recipe } from "./recipe";
import { startRender } from "./render-client";

/** A size a picture can be saved at, and how many landings it takes to fill it in on each kind of hardware. */
export interface Quality {
  width: number;
  height: number;
  gpuHops: number;
  cpuHops: number;
}

export const QUALITIES: Record<string, Quality> = {
  // quick to make: for keeping an idea so it can be opened and improved later
  Draft: { width: 960, height: 540, gpuHops: 60_000_000, cpuHops: 15_000_000 },
  "1080p": { width: 1920, height: 1080, gpuHops: 300_000_000, cpuHops: 80_000_000 },
  "4K": { width: 3840, height: 2160, gpuHops: 1_000_000_000, cpuHops: 200_000_000 },
  "8K": { width: 7680, height: 4320, gpuHops: 4_000_000_000, cpuHops: 0 },
};

/** Which sizes this machine can make: the CPU can't do 8K in any sensible time, and a card needs room for it. */
export async function availableQualities(): Promise<string[]> {
  const gpu = await getGpu();
  return Object.entries(QUALITIES)
    .filter(([, q]) => (gpu ? fitsOnGpu(gpu, q.width, q.height) : q.cpuHops > 0))
    .map(([name]) => name);
}

/** The simulation's light at full size, on the graphics card if there is one. */
async function renderPixels(
  recipe: Recipe,
  { width, height, gpuHops, cpuHops }: Quality,
  onProgress: (progress: number) => void,
): Promise<Uint8ClampedArray> {
  const gpu = await getGpu();
  if (gpu && fitsOnGpu(gpu, width, height)) {
    return renderStillGpu(gpu, recipe, width, height, gpuHops, onProgress);
  }
  return startRender(
    { recipe, width, height, iterations: cpuHops, live: false },
    () => {},
    onProgress,
  ).finished;
}

/** Just the simulation's light at the given size, black where nothing lands: ready to be screened over a backdrop. */
export async function renderLightCanvas(
  recipe: Recipe,
  quality: Quality,
  onProgress: (progress: number) => void = () => {},
): Promise<HTMLCanvasElement> {
  const { width, height } = quality;
  const pixels = await renderPixels(recipe, quality, onProgress);
  const light = document.createElement("canvas");
  light.width = width;
  light.height = height;
  light
    .getContext("2d")
    ?.putImageData(new ImageData(pixels as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
  return light;
}

/** Draws a whole look (simulation, backdrop and words together) at the given size, as a canvas. */
export async function renderLookCanvas(
  look: Look,
  quality: Quality,
  onProgress: (progress: number) => void = () => {},
): Promise<HTMLCanvasElement> {
  const light = await renderLightCanvas(look.recipe, quality, onProgress);
  return composeLook(look, light, quality.width, quality.height);
}

const toPng = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Couldn't make the PNG"))),
      "image/png",
    ),
  );

/** Draws a whole look at full size and returns it as a PNG. */
export async function renderLookPng(
  look: Look,
  quality: Quality,
  onProgress: (progress: number) => void,
): Promise<Blob> {
  return toPng(await renderLookCanvas(look, quality, onProgress));
}

/** How many pictures across and down a mosaic has. */
export interface MosaicGrid {
  cols: number;
  rows: number;
}

/** The size of one tile when a mosaic of this grid is saved at `quality`: the same amount of light per pixel as a single picture of that size. */
export function tileQuality(quality: Quality, { cols, rows }: MosaicGrid): Quality {
  return {
    width: Math.floor(quality.width / cols),
    height: Math.floor(quality.height / rows),
    gpuHops: Math.ceil(quality.gpuHops / (cols * rows)),
    cpuHops: Math.ceil(quality.cpuHops / (cols * rows)),
  };
}

/**
 * Draws one look per tile, row by row, and joins them into one PNG of the quality's size.
 * With `joined`, the tiles are one picture instead: that look's backdrop runs across the whole mosaic, and every tile's light
 * is screened over it.
 */
export async function renderMosaicPng(
  looks: Look[],
  grid: MosaicGrid,
  quality: Quality,
  onProgress: (progress: number) => void,
  joined?: Look,
): Promise<Blob> {
  const tile = tileQuality(quality, grid);
  const canvas = document.createElement("canvas");
  canvas.width = tile.width * grid.cols;
  canvas.height = tile.height * grid.rows;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  const count = grid.cols * grid.rows;
  if (joined) drawBackdrop(ctx, canvas.width, canvas.height, joined.backdrop);
  for (let i = 0; i < count; i++) {
    const look = looks[i];
    if (!look) continue;
    const progress = (done: number) => onProgress((i + done) / count);
    const x = (i % grid.cols) * tile.width;
    const y = Math.floor(i / grid.cols) * tile.height;
    if (joined) {
      const light = await renderLightCanvas(look.recipe, tile, progress);
      ctx.globalCompositeOperation = "screen";
      ctx.drawImage(light, x, y);
      ctx.globalCompositeOperation = "source-over";
    } else {
      ctx.drawImage(await renderLookCanvas(look, tile, progress), x, y);
    }
  }
  return toPng(canvas);
}
