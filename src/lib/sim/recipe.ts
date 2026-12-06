import { z } from "zod";

/** The formulas on offer, in the order the graphics card knows them by. Each moves a point using up to four numbers a, b, c, d. */
export const FAMILIES = [
  "clifford",
  "dejong",
  "svensson",
  "gumowski",
  "ikeda",
  "hopalong",
  "lorenz",
  "rossler",
  "aizawa",
  "thomas",
  "halvorsen",
  "flow",
] as const;
export type Family = (typeof FAMILIES)[number];

/** What decides a point's color: where it is around the middle, how far out, how far it just jumped, or its direction of travel. */
export const COLOR_MODES = ["angle", "radius", "speed", "flow"] as const;
export type ColorMode = (typeof COLOR_MODES)[number];

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i);

/** Everything needed to draw one picture. The same recipe always draws the same picture, at any size. */
export const recipeSchema = z.object({
  /** seeds the starting point, so the picture is exactly repeatable */
  seed: z.number().int().min(0).max(0xffffffff),
  family: z.enum(FAMILIES),
  params: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  /** how many rotated copies are drawn around the middle */
  symmetry: z.number().int().min(1).max(12),
  /** 1 fits the picture to the frame; bigger zooms in */
  zoom: z.number().min(0.3).max(4),
  /** turns the whole picture, in degrees */
  rotation: z.number().min(0).max(360),
  /** for the 3D formulas: which way the camera looks around, in degrees */
  yaw: z.number().min(0).max(360).default(0),
  /** for the 3D formulas: how far the camera looks down (or up, if negative), in degrees */
  pitch: z.number().min(-90).max(90).default(0),
  /** brightness of the dim parts: higher lifts faint trails out of the dark */
  exposure: z.number().min(0.05).max(20),
  gamma: z.number().min(1).max(4),
  colorMode: z.enum(COLOR_MODES),
  /** 2 to 8 colors, blended in order from dim to bright */
  palette: z.array(hexColor).min(2).max(8),
  /** slides the palette along itself, 0 to 1 and around */
  paletteShift: z.number().min(0).max(1),
});

export type Recipe = z.infer<typeof recipeSchema>;
