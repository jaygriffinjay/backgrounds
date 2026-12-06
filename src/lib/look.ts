import { z } from "zod";
import { randomBackground } from "./color";
import type { CatalogFont } from "./google-fonts";
import { pickWeight } from "./google-fonts";
import { randomRecipe } from "./sim/attractor";
import { recipeSchema } from "./sim/recipe";

const hexColor = z.string().regex(/^#[0-9a-f]{6}$/i);

/** What sits behind the simulation: a flat color or a gradient (the same two ends mean flat). */
export const backdropSchema = z.object({
  from: hexColor,
  to: hexColor,
  /** gradient direction in degrees, as in CSS linear-gradient */
  angle: z.number().min(0).max(360),
});

/** Optional words over the picture. Everything is kept when it's switched off, so switching it back on restores it. */
export const textSchema = z.object({
  enabled: z.boolean(),
  content: z.string().max(120),
  family: z.string().min(1),
  weight: z.number().int().min(100).max(900),
  /** letter-spacing, in em */
  tracking: z.number().min(-0.2).max(0.5),
  /** a multiplier on the base size, which is 3.9% of the picture's width */
  size: z.number().min(0.4).max(2.5),
  /** how far the text's bottom edge sits above the picture's bottom edge, in percent of the picture's width */
  y: z.number().min(-10).max(60),
  color: hexColor,
});

/** Everything that makes one finished picture: the simulation, what's behind it, and any words over it. */
export const lookSchema = z.object({
  recipe: recipeSchema,
  backdrop: backdropSchema,
  text: textSchema,
});

export type Backdrop = z.infer<typeof backdropSchema>;
export type TextLayer = z.infer<typeof textSchema>;
export type Look = z.infer<typeof lookSchema>;

export const defaultText: TextLayer = {
  enabled: false,
  content: "Your title",
  family: "Geist",
  weight: 500,
  tracking: 0.01,
  size: 1,
  y: 4.4,
  color: "#e6e6ee",
};

/** The four parts of a look that can each be rerolled, or locked so a reroll leaves them alone. */
export const SECTIONS = ["shape", "colors", "backdrop", "text"] as const;
export type Section = (typeof SECTIONS)[number];
export type Locks = Record<Section, boolean>;

export const noLocks: Locks = { shape: false, colors: false, backdrop: false, text: false };

/** The recipe's fields that decide the drawing's form, and the ones that decide its colors. */
const SHAPE_FIELDS = [
  "seed",
  "family",
  "params",
  "symmetry",
  "zoom",
  "rotation",
  "yaw",
  "pitch",
] as const;
const COLOR_FIELDS = ["palette", "colorMode", "paletteShift", "exposure", "gamma"] as const;

/** A brand new random look. */
export function newLook(random: () => number = Math.random): Look {
  return {
    recipe: randomRecipe(Math.floor(random() * 2 ** 32)),
    backdrop: randomBackground(random),
    text: defaultText,
  };
}

interface RollOptions {
  locks: Locks;
  /** reroll just this part (a locked part still stays as it is) */
  only?: Section;
  /** the font list, so the text part can pick a new font; without it the text part stays */
  fonts?: CatalogFont[];
  random?: () => number;
}

/** Rerolls the parts of a look that aren't locked: all of them, or just `only`. */
export function rollLook(
  current: Look,
  { locks, only, fonts, random = Math.random }: RollOptions,
): Look {
  const rolling = (section: Section) => (only ? only === section : true) && !locks[section];
  const fresh = randomRecipe(Math.floor(random() * 2 ** 32));
  const recipe = { ...current.recipe };
  if (rolling("shape")) {
    for (const field of SHAPE_FIELDS) Object.assign(recipe, { [field]: fresh[field] });
  }
  if (rolling("colors")) {
    for (const field of COLOR_FIELDS) Object.assign(recipe, { [field]: fresh[field] });
  }

  let text = current.text;
  const font = fonts?.length ? fonts[Math.floor(random() * fonts.length)] : undefined;
  if (rolling("text") && font) {
    text = { ...text, family: font.family, weight: pickWeight(font.weights, text.weight) };
  }
  return {
    recipe,
    backdrop: rolling("backdrop") ? randomBackground(random) : current.backdrop,
    text,
  };
}
