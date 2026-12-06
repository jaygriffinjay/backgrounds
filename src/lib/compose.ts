// Puts a finished picture together on a 2D canvas: the backdrop, the simulation's light screened over it, then the
// words. The live view uses the same text drawing, and CSS draws the same backdrop and blend, so what you see is what exports.

import { loadFont } from "./google-fonts";
import type { Backdrop, Look, TextLayer } from "./look";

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

/** Draws the words, sized and placed in units of the picture's width so they look the same at any resolution. The font must be loaded already. */
export function drawText(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  text: TextLayer,
) {
  if (!text.enabled || !text.content.trim()) return;
  const size = width * 0.039 * text.size;
  ctx.save();
  ctx.font = `${text.weight} ${size}px "${text.family}", system-ui, sans-serif`;
  ctx.letterSpacing = `${text.tracking * size}px`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = text.color;
  // a faint glow in the text's own color, so the words belong to the artwork
  ctx.shadowColor = `${text.color}59`;
  ctx.shadowBlur = width * 0.016;
  // the bottom edge sits `y` percent of the width above the bottom; the baseline is a little above that edge, past the descenders
  ctx.fillText(text.content, width / 2, height - (text.y / 100) * width - size * 0.2);
  ctx.restore();
}

/** The finished picture: backdrop, then the simulation's light screened over it (black adds nothing), then the words. */
export async function composeLook(
  look: Look,
  simulation: CanvasImageSource,
  width: number,
  height: number,
) {
  if (look.text.enabled) await loadFont(look.text.family, look.text.weight, look.text.content);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
  drawBackdrop(ctx, width, height, look.backdrop);
  ctx.globalCompositeOperation = "screen";
  ctx.drawImage(simulation, 0, 0, width, height);
  ctx.globalCompositeOperation = "source-over";
  drawText(ctx, width, height, look.text);
  return canvas;
}
