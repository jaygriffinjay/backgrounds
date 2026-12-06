import { describe, expect, it } from "vitest";
import { lookSchema, newLook, noLocks, rollLook } from "./look";
import { createRng } from "./sim/rng";

describe("newLook", () => {
  // Checks: a brand new look.
  // Expected: it passes the schema, so it can always be saved.
  it("is valid", () => {
    expect(() => lookSchema.parse(newLook(createRng(1)))).not.toThrow();
  });

  // Checks: a look saved before the words were removed, still carrying its text layer.
  // Expected: it still loads, and the old words are dropped.
  it("still reads looks saved with words", () => {
    const old = { ...newLook(createRng(1)), text: { enabled: true, content: "Old title" } };
    const read = lookSchema.parse(old);
    expect(read).not.toHaveProperty("text");
  });
});

describe("rollLook", () => {
  const start = newLook(createRng(5));

  // Checks: rolling everything with nothing locked.
  // Expected: the shape (seed), the colors and the backdrop all change.
  it("changes every unlocked part", () => {
    const next = rollLook(start, { locks: noLocks, random: createRng(9) });
    expect(next.recipe.seed).not.toBe(start.recipe.seed);
    expect(next.recipe.palette).not.toEqual(start.recipe.palette);
    expect(next.backdrop).not.toEqual(start.backdrop);
  });

  // Checks: rolling with the shape and the colors locked.
  // Expected: those stay exactly as they were, while the backdrop still changes.
  it("leaves locked parts alone", () => {
    const next = rollLook(start, {
      locks: { ...noLocks, shape: true, colors: true },
      random: createRng(9),
    });
    expect(next.recipe).toEqual(start.recipe);
    expect(next.backdrop).not.toEqual(start.backdrop);
  });

  // Checks: rerolling only the colors.
  // Expected: the shape and the backdrop are untouched; the palette is new.
  it("rerolls just one part when asked", () => {
    const next = rollLook(start, { locks: noLocks, only: "colors", random: createRng(9) });
    expect(next.recipe.params).toBe(start.recipe.params);
    expect(next.recipe.seed).toBe(start.recipe.seed);
    expect(next.backdrop).toEqual(start.backdrop);
    expect(next.recipe.palette).not.toEqual(start.recipe.palette);
  });
});
