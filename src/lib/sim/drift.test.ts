import { describe, expect, it } from "vitest";
import { createDrift, RADIUS, stepDrift } from "./drift";

describe("drift", () => {
  // Checks: two drifts with the same seed stepped the same way.
  // Expected: they end at exactly the same numbers.
  it("repeats for the same seed", () => {
    const a = createDrift([1, 1, 1, 1], 5);
    const b = createDrift([1, 1, 1, 1], 5);
    for (let i = 0; i < 100; i++) {
      stepDrift(a, 1 / 60, 1);
      stepDrift(b, 1 / 60, 1);
    }
    expect(a.params).toEqual(b.params);
  });

  // Checks: the numbers start where they were given, and a single small step barely moves them.
  // Expected: unchanged at the start; within 0.01 after 1/60 of a second.
  it("starts from where it is and moves smoothly", () => {
    const start: [number, number, number, number] = [0.5, -0.5, 1.2, -1.2];
    const drift = createDrift(start, 3);
    expect(drift.params).toEqual(start);
    stepDrift(drift, 1 / 60, 1);
    const farthest = Math.max(...drift.params.map((p, i) => Math.abs(p - (start[i] as number))));
    expect(farthest).toBeLessThan(0.01);
  });

  // Checks: a long run, starting at the edge of the allowed range.
  // Expected: the numbers move away from where they began, never leave [-3, 3], and never stray more than RADIUS from home.
  it("wanders near home without leaving the range", () => {
    const drift = createDrift([2.99, -2.99, 0, 0], 9);
    let moved = false;
    for (let i = 0; i < 20000; i++) {
      stepDrift(drift, 1 / 60, 2);
      expect(drift.params.every((p) => p >= -3 && p <= 3)).toBe(true);
      expect(
        drift.params.every((p, k) => Math.abs(p - (drift.home[k] as number)) <= RADIUS + 1e-9),
      ).toBe(true);
      moved ||= drift.params[2] !== 0;
    }
    expect(moved).toBe(true);
  });
});
