import { z } from "zod";
import { randomBackground } from "./color";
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

/** Everything that makes one finished picture: the simulation and what's behind it. */
export const lookSchema = z.object({
  recipe: recipeSchema,
  backdrop: backdropSchema,
});

export type Backdrop = z.infer<typeof backdropSchema>;
export type Look = z.infer<typeof lookSchema>;

/** The three parts of a look that can each be rerolled, or locked so a reroll leaves them alone. */
export const SECTIONS = ["shape", "colors", "backdrop"] as const;
export type Section = (typeof SECTIONS)[number];
export type Locks = Record<Section, boolean>;

export const noLocks: Locks = { shape: false, colors: false, backdrop: false };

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

/** A look drawn in another look's colors and backdrop: its own shape, in the other's style. */
export function joinLook(look: Look, theme: Look): Look {
  const recipe = { ...look.recipe };
  for (const field of COLOR_FIELDS) Object.assign(recipe, { [field]: theme.recipe[field] });
  return { recipe, backdrop: theme.backdrop };
}

/** A brand new random look. */
export function newLook(random: () => number = Math.random): Look {
  return {
    recipe: randomRecipe(Math.floor(random() * 2 ** 32)),
    backdrop: randomBackground(random),
  };
}

interface RollOptions {
  locks: Locks;
  /** reroll just this part (a locked part still stays as it is) */
  only?: Section;
  random?: () => number;
}

/** Rerolls the parts of a look that aren't locked: all of them, or just `only`. */
export function rollLook(current: Look, { locks, only, random = Math.random }: RollOptions): Look {
  const rolling = (section: Section) => (only ? only === section : true) && !locks[section];
  const fresh = randomRecipe(Math.floor(random() * 2 ** 32));
  const recipe = { ...current.recipe };
  if (rolling("shape")) {
    for (const field of SHAPE_FIELDS) Object.assign(recipe, { [field]: fresh[field] });
  }
  if (rolling("colors")) {
    for (const field of COLOR_FIELDS) Object.assign(recipe, { [field]: fresh[field] });
  }

  return {
    recipe,
    backdrop: rolling("backdrop") ? randomBackground(random) : current.backdrop,
  };
}
