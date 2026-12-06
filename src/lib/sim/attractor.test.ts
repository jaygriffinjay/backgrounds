import { describe, expect, it } from "vitest";
import {
  accumulate,
  createCanvas,
  fitView,
  isInteresting,
  mergeCanvases,
  randomRecipe,
  startOrbit,
  toPixels,
} from "./attractor";
import { type Recipe, recipeSchema } from "./recipe";
import { createRng } from "./rng";

// A Clifford attractor known to fill the area richly
const clifford: Recipe = recipeSchema.parse({
  seed: 1,
  family: "clifford",
  params: [-1.4, 1.6, 1.0, 0.7],
  symmetry: 1,
  zoom: 1,
  rotation: 0,
  exposure: 1,
  gamma: 2,
  colorMode: "angle",
  palette: ["#102040", "#3070ff", "#ffffff"],
  paletteShift: 0,
});

describe("createRng", () => {
  // Checks: two generators with the same seed.
  // Expected: they produce the same numbers, and every number is in [0, 1).
  it("repeats for the same seed", () => {
    const a = createRng(7);
    const b = createRng(7);
    const run = Array.from({ length: 5 }, () => a());
    expect(run).toEqual(Array.from({ length: 5 }, () => b()));
    expect(run.every((n) => n >= 0 && n < 1)).toBe(true);
  });
});

describe("isInteresting", () => {
  // Checks: a recipe whose numbers are all zero, which collapses to a single point.
  // Expected: rejected.
  it("rejects a collapsed attractor", () => {
    expect(isInteresting({ ...clifford, params: [0, 0, 0, 0] })).toBe(false);
  });

  // Checks: a known rich attractor.
  // Expected: accepted.
  it("accepts a rich attractor", () => {
    expect(isInteresting(clifford)).toBe(true);
  });
});

describe("randomRecipe", () => {
  // Checks: the same seed twice, and a different seed.
  // Expected: identical recipes for the same seed, a different one otherwise; each passes the schema.
  it("is repeatable and valid", () => {
    expect(randomRecipe(42)).toEqual(randomRecipe(42));
    expect(randomRecipe(42)).not.toEqual(randomRecipe(43));
    expect(() => recipeSchema.parse(randomRecipe(99))).not.toThrow();
  });
});

describe("accumulate", () => {
  // Checks: 20,000 hops with 3-fold symmetry, with the picture fitted to the frame.
  // Expected: nearly all of the 60,000 landings fall inside the frame, and the same recipe draws the same density twice.
  it("lights the canvas and repeats exactly", () => {
    const recipe = { ...clifford, symmetry: 3 };
    const draw = () => {
      const canvas = createCanvas(160, 90);
      accumulate(canvas, recipe, fitView(recipe, 160, 90), startOrbit(recipe), 20000);
      return canvas;
    };
    const first = draw();
    const densityOf = (c: ReturnType<typeof createCanvas>) => c.data.filter((_, i) => i % 4 === 0);
    const total = densityOf(first).reduce((sum, d) => sum + d, 0);
    expect(total).toBeGreaterThan(55000);
    expect(total).toBeLessThanOrEqual(60000);
    expect(Array.from(draw().data)).toEqual(Array.from(first.data));
  });
});

describe("toPixels", () => {
  // Checks: an empty canvas, then a lit one.
  // Expected: empty is opaque black; lit has some bright pixel and every alpha is 255.
  it("makes black from nothing and light from landings", () => {
    const empty = createCanvas(8, 8);
    const blank = new Uint8ClampedArray(8 * 8 * 4);
    toPixels(empty, clifford, blank);
    expect(Math.max(...blank.filter((_, i) => i % 4 !== 3))).toBe(0);

    const lit = createCanvas(160, 90);
    accumulate(lit, clifford, fitView(clifford, 160, 90), startOrbit(clifford), 50000);
    const pixels = new Uint8ClampedArray(160 * 90 * 4);
    toPixels(lit, clifford, pixels);
    expect(Math.max(...pixels.filter((_, i) => i % 4 !== 3))).toBeGreaterThan(200);
    expect(pixels.every((v, i) => i % 4 !== 3 || v === 255)).toBe(true);
  });
});

describe("mergeCanvases", () => {
  // Checks: two shards of the same picture drawn from different starting points, then added together.
  // Expected: the merged light is exactly the sum of the two, and the shards differ from each other.
  it("adds shards together", () => {
    const shard = (n: number) => {
      const canvas = createCanvas(64, 36);
      accumulate(canvas, clifford, fitView(clifford, 64, 36), startOrbit(clifford, n), 5000);
      return canvas;
    };
    const [a, b] = [shard(0), shard(1)];
    const merged = mergeCanvases([a, b]);
    expect(
      merged.data.every((v, i) => v === Math.fround((a.data[i] as number) + (b.data[i] as number))),
    ).toBe(true);
    expect(Array.from(a.data)).not.toEqual(Array.from(b.data));
  });
});
