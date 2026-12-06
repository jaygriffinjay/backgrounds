import { describe, expect, it } from "vitest";
import { accumulate, createCanvas, fitView, isInteresting, startOrbit } from "./attractor";
import { createDrift, stepDrift } from "./drift";
import { FAMILY_INFO, paramSpecs } from "./families";
import { FAMILIES, type Recipe, recipeSchema } from "./recipe";

/** a recipe for a formula at the numbers it starts with */
function homeRecipe(family: Recipe["family"], patch: Partial<Recipe> = {}): Recipe {
  const info = FAMILY_INFO[family];
  return recipeSchema.parse({
    seed: 4,
    family,
    params: info.home,
    symmetry: 1,
    zoom: 1,
    rotation: 0,
    exposure: 1,
    gamma: 2,
    colorMode: "angle",
    palette: ["#102040", "#3070ff", "#ffffff"],
    paletteShift: 0,
    yaw: info.dim3 ? 20 : 0,
    pitch: info.dim3 ? 15 : 0,
    ...patch,
  });
}

describe("recipe", () => {
  // Checks: a recipe saved before the camera angles existed.
  // Expected: parsing fills yaw and pitch with 0, so old pictures still open.
  it("fills in the camera for older recipes", () => {
    const { yaw: _yaw, pitch: _pitch, ...older } = homeRecipe("clifford");
    const parsed = recipeSchema.parse(older);
    expect(parsed.yaw).toBe(0);
    expect(parsed.pitch).toBe(0);
  });
});

describe.each(FAMILIES)("%s", (family) => {
  // Checks: the formula at the numbers it starts with.
  // Expected: its orbit spreads over enough area to count as a rich picture.
  it("starts from a rich picture", () => {
    expect(isInteresting(homeRecipe(family))).toBe(true);
  });

  // Checks: drawing 200k hops of the formula into a small canvas.
  // Expected: light lands in many pixels, every counter is finite, and the same recipe gives the same light.
  it("draws light, the same every time", () => {
    const recipe = homeRecipe(family);
    const draw = () => {
      const canvas = createCanvas(160, 90);
      const view = fitView(recipe, 160, 90, 3000);
      accumulate(canvas, recipe, view, startOrbit(recipe, 0, view.extent), 200_000);
      return canvas;
    };
    const first = draw();
    const lit = first.data.filter((_, i) => i % 4 === 0 && (first.data[i] as number) > 0).length;
    expect(lit).toBeGreaterThan(300);
    expect(first.data.every(Number.isFinite)).toBe(true);
    expect(draw().data).toEqual(first.data);
  });

  // Checks: the drift of the formula's numbers over a long time.
  // Expected: each used number stays in its range, and a number the formula doesn't use never moves.
  it("drifts within its ranges", () => {
    const info = FAMILY_INFO[family];
    const drift = createDrift(info.home, 3, family);
    for (let i = 0; i < 5000; i++) {
      stepDrift(drift, 1 / 60, 2);
      info.params.forEach((spec, k) => {
        const value = drift.params[k] as number;
        if (spec) {
          expect(value).toBeGreaterThanOrEqual(spec.min);
          expect(value).toBeLessThanOrEqual(spec.max);
        } else {
          expect(value).toBe(info.home[k]);
        }
      });
    }
  });
});

describe("camera", () => {
  // Checks: the same flow seen from two yaw angles.
  // Expected: the fit differs (the shape is seen from a different side).
  it("changes what a 3D formula looks like", () => {
    const front = fitView(homeRecipe("lorenz", { yaw: 0 }), 640, 360);
    const side = fitView(homeRecipe("lorenz", { yaw: 90 }), 640, 360);
    expect(side.scale).not.toBeCloseTo(front.scale, 1);
  });

  // Checks: a 2D formula given a camera angle.
  // Expected: the angle is ignored, so the picture is the same.
  it("is ignored by 2D formulas", () => {
    const a = fitView(homeRecipe("clifford", { yaw: 0 }), 640, 360);
    const b = fitView(homeRecipe("clifford", { yaw: 120, pitch: 50 }), 640, 360);
    expect(b.scale).toBe(a.scale);
  });
});

describe("paramSpecs", () => {
  // Checks: formulas with fewer than four numbers.
  // Expected: only the numbers they use are listed, at their own positions.
  it("lists only the numbers a formula uses", () => {
    expect(paramSpecs("thomas").map((p) => p.index)).toEqual([0]);
    expect(paramSpecs("hopalong").map((p) => p.index)).toEqual([0, 1, 2]);
    expect(paramSpecs("flow").map((p) => p.index)).toEqual([0, 1, 2, 3]);
  });
});
