import { hslToHex } from "../color";
import { between, pick, type Rng } from "./rng";

/** The hue offsets, in degrees, of each family of color harmony. */
const HARMONIES: Record<string, number[]> = {
  analogous: [0, 20, 40, 60],
  complementary: [0, 15, 180, 195],
  triad: [0, 120, 240, 270],
  split: [0, 150, 210, 30],
  mono: [0, 6, 12, 18],
};

/** Four to five colors that climb from a deep, saturated tone to a bright, pale one, around one color idea. */
export function randomPalette(rng: Rng): string[] {
  const base = rng() * 360;
  const offsets = HARMONIES[pick(rng, Object.keys(HARMONIES))] as number[];
  const lightness = [26, 46, 64, 84];
  return lightness.map((light, i) =>
    hslToHex(
      (base + (offsets[i] as number) + 360) % 360,
      i === lightness.length - 1 ? between(rng, 30, 70) : between(rng, 65, 95),
      light + between(rng, -4, 4),
    ),
  );
}

/** The palette as 256 smooth steps of red, green, blue (0 to 1 each), slid along by `shift` (0 to 1, wrapping around). */
export function paletteLut(palette: string[], shift: number): Float32Array {
  const stops = palette.map((hex) => [
    Number.parseInt(hex.slice(1, 3), 16) / 255,
    Number.parseInt(hex.slice(3, 5), 16) / 255,
    Number.parseInt(hex.slice(5, 7), 16) / 255,
  ]) as [number, number, number][];
  const lut = new Float32Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = (((i / 256 + shift) % 1) + 1) % 1;
    // out and back (0 to 1 to 0), so sliding the palette never jumps from its last color to its first
    const position = (t < 0.5 ? t * 2 : 2 - t * 2) * (stops.length - 1);
    const from = Math.floor(position);
    const mix = position - from;
    const a = stops[from] as [number, number, number];
    const b = stops[Math.min(from + 1, stops.length - 1)] as [number, number, number];
    for (let c = 0; c < 3; c++)
      lut[i * 3 + c] = (a[c] as number) * (1 - mix) + (b[c] as number) * mix;
  }
  return lut;
}
