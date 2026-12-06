// Puts a finished picture together on a 2D canvas: the backdrop, then the simulation's light screened over it. CSS draws
// the same backdrop and blend in the live view, so what you see is what exports.

import type { Backdrop, Look } from "./look";

/** Where a CSS linear-gradient of this angle starts and ends in a box: it runs through the center and just reaches the corners. */
export function gradientLine(width: number, height: number, angle: number) {
  const radians = (angle * Math.PI) / 180;
  const dx = Math.sin(radians);
  const dy = -Math.cos(radians);
  const length = Math.abs(width * dx) + Math.abs(height * dy);
  return {
    x0: width / 2 - (dx * length) / 2,
    y0: height / 2 - (dy * length) / 2,
    x1: width / 2 + (dx * length) / 2,
    y1: height / 2 + (dy * length) / 2,
  };
}

export function drawBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  backdrop: Backdrop,
) {
  if (backdrop.from === backdrop.to) {
    ctx.fillStyle = backdrop.from;
  } else {
    const { x0, y0, x1, y1 } = gradientLine(width, height, backdrop.angle);
    const gradient = ctx.createLinearGradient(x0, y0, x1, y1);
    gradient.addColorStop(0, backdrop.from);
    gradient.addColorStop(1, backdrop.to);
    ctx.fillStyle = gradient;
  }
  ctx.fillRect(0, 0, width, height);
}

/** The finished picture: backdrop, then the simulation's light screened over it (black adds nothing). */
export async function composeLook(
  look: Look,
  simulation: CanvasImageSource,
  width: number,
  height: number,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  drawBackdrop(ctx, width, height, look.backdrop);
  ctx.globalCompositeOperation = "screen";
  ctx.drawImage(simulation, 0, 0, width, height);
  ctx.globalCompositeOperation = "source-over";
  return canvas;
}
