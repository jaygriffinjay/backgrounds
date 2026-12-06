import { FAMILY_INFO } from "./families";
import type { Family } from "./recipe";
import { createRng, type Rng } from "./rng";

/** The four numbers of a recipe as they wander during a live simulation. */
export interface Drift {
  family: Family;
  params: [number, number, number, number];
  velocity: [number, number, number, number];
  /** where the numbers started: the wandering is a spring around this, so it explores near a picture you chose instead of drifting off into the boring parts of the math */
  home: [number, number, number, number];
  rng: Rng;
}

/** how far a number may stray from where it started, for a number whose slider spans 6 (the classic formulas' -3 to 3); wider or narrower ranges scale to match */
export const RADIUS = 0.5;
const REFERENCE_SPAN = 6;

/** Starts a drift from where the numbers are now, with no motion yet, so playing continues from the still you were looking at. */
export function createDrift(
  params: Drift["params"],
  seed: number,
  family: Family = "clifford",
): Drift {
  return {
    family,
    params: [...params],
    velocity: [0, 0, 0, 0],
    home: [...params],
    rng: createRng(seed),
  };
}

/** Moves the numbers on by `seconds`. Each one is pushed a little at random and pulled gently back toward home, with friction, so the motion is smooth and curvy and never jerks. `speed` scales how fast they wander. Each number moves in proportion to its own range, and a number the formula doesn't use stays put. */
export function stepDrift(drift: Drift, seconds: number, speed: number): void {
  const specs = FAMILY_INFO[drift.family].params;
  for (let i = 0; i < 4; i++) {
    const spec = specs[i];
    if (!spec) continue;
    const scale = (spec.max - spec.min) / REFERENCE_SPAN;
    const home = drift.home[i] as number;
    const maxVelocity = 0.2 * speed * scale;
    let velocity = drift.velocity[i] as number;
    velocity += (drift.rng() - 0.5) * 3 * speed * scale * seconds;
    velocity -= 1.5 * ((drift.params[i] as number) - home) * seconds;
    velocity *= 1 - Math.min(1, 0.8 * seconds);
    velocity = Math.max(-maxVelocity, Math.min(maxVelocity, velocity));
    let value = (drift.params[i] as number) + velocity * seconds;
    const low = Math.max(spec.min, home - RADIUS * scale);
    const high = Math.min(spec.max, home + RADIUS * scale);
    if (value > high || value < low) {
      value = Math.max(low, Math.min(high, value));
      velocity = -velocity;
    }
    drift.velocity[i] = velocity;
    drift.params[i] = value;
  }
}
