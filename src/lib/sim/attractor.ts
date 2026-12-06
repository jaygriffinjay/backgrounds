// Draws a chaotic system as light: a point moves by a fixed rule millions of times, and every landing adds a
// little color to the pixel it hits. Where the point lands often, the picture glows. The rule is a map (hop from
// (x, y) to the next (x, y)), a flow (a tiny step along a 3D current, seen from a camera) or a field (a point carried
// through a swirling 2D current and started again somewhere new now and then).
//
// Everything here is plain math on typed arrays, so it runs in a worker, in a test, at any size.

import { FAMILY_INFO, FIELD_HALF_HEIGHT, FIELD_LIFE } from "./families";
import { paletteLut, randomPalette } from "./palette";
import { FAMILIES, type Recipe, recipeSchema } from "./recipe";
import { between, createRng, pick, type Rng } from "./rng";

/** Where a point is and what color it is carrying: enough to carry on a picture where it left off. */
export interface Orbit {
  x: number;
  y: number;
  /** only the 3D formulas use this */
  z: number;
  /** the color position, 0 to 1 */
  color: number;
  /** how many steps since a field point last started over */
  age: number;
  /** true when the last step moved the point somewhere unrelated (it started over), so the jump doesn't count as speed */
  jumped: boolean;
  /** where a field point starts over */
  rng: Rng;
}

/** Advances an orbit by one step, in place. */
type Stepper = (s: Orbit) => void;

const GOLDEN_ANGLE = 2.399963;

/** The angle the first wave of a flow field points at, from the seed. */
export function flowAngle(seed: number): number {
  return (seed % 6283) / 1000;
}

/** The four waves a flow field is made of: how each points, how tightly it ripples, and where it starts. The current at a spot is the sum of the four. */
function flowWaves(recipe: Recipe) {
  const [a, b, c, d] = recipe.params;
  return Array.from({ length: 4 }, (_, i) => {
    const angle = flowAngle(recipe.seed) + i * GOLDEN_ANGLE;
    return {
      dx: Math.cos(angle),
      dy: Math.sin(angle),
      k: a * (1 + c * 0.35 * i),
      phase: i * 1.7 + d * (1 + 0.37 * i),
      rx: Math.cos(angle + b),
      ry: Math.sin(angle + b),
    };
  });
}

/** The current of a flow field at (x, y). */
function flowVelocity(recipe: Recipe): (x: number, y: number, out: [number, number]) => void {
  const waves = flowWaves(recipe);
  return (x, y, out) => {
    let vx = 0;
    let vy = 0;
    for (const w of waves) {
      const m = Math.cos(w.k * (w.dx * x + w.dy * y) + w.phase);
      vx += m * w.rx;
      vy += m * w.ry;
    }
    out[0] = vx * 0.5;
    out[1] = vy * 0.5;
  };
}

/** The rule of a recipe's formula, as a function that moves an orbit one step. `extent` is how far out a field point may go before it starts over. */
function makeStepper(recipe: Recipe, extent: number): Stepper {
  const [a, b, c, d] = recipe.params;
  const info = FAMILY_INFO[recipe.family];
  const dt = info.dt;
  const [startX, startY, startZ] = info.start;

  if (info.kind === "field") {
    const velocity = flowVelocity(recipe);
    const v: [number, number] = [0, 0];
    return (s) => {
      s.age++;
      velocity(s.x, s.y, v);
      let nx = s.x + dt * v[0];
      let ny = s.y + dt * v[1];
      s.jumped = false;
      if (s.age > FIELD_LIFE || Math.abs(nx) > extent || Math.abs(ny) > extent) {
        nx = (s.rng() * 2 - 1) * extent;
        ny = (s.rng() * 2 - 1) * extent;
        s.age = 0;
        s.jumped = true;
      }
      s.x = nx;
      s.y = ny;
    };
  }

  let raw: Stepper;
  switch (recipe.family) {
    case "clifford":
      raw = (s) => {
        const { x, y } = s;
        s.x = Math.sin(a * y) + c * Math.cos(a * x);
        s.y = Math.sin(b * x) + d * Math.cos(b * y);
      };
      break;
    case "dejong":
      raw = (s) => {
        const { x, y } = s;
        s.x = Math.sin(a * y) - Math.cos(b * x);
        s.y = Math.sin(c * x) - Math.cos(d * y);
      };
      break;
    case "svensson":
      raw = (s) => {
        const { x, y } = s;
        s.x = d * Math.sin(a * x) - Math.sin(b * y);
        s.y = c * Math.cos(a * x) + Math.cos(b * y);
      };
      break;
    case "gumowski": {
      const f = (x: number) => a * x + (2 * (1 - a) * x * x) / (1 + x * x);
      raw = (s) => {
        const { x, y } = s;
        const nx = y + b * (1 - c * y * y) * y + f(x);
        s.x = nx;
        s.y = -x + f(nx);
      };
      break;
    }
    case "ikeda":
      raw = (s) => {
        const { x, y } = s;
        const t = b - c / (1 + d * (x * x + y * y));
        s.x = 1 + a * (x * Math.cos(t) - y * Math.sin(t));
        s.y = a * (x * Math.sin(t) + y * Math.cos(t));
      };
      break;
    case "hopalong":
      raw = (s) => {
        const { x, y } = s;
        s.x = y - Math.sign(x) * Math.sqrt(Math.abs(b * x - c));
        s.y = a - x;
      };
      break;
    case "lorenz":
      raw = (s) => {
        const { x, y, z } = s;
        s.x = x + dt * (a * (y - x));
        s.y = y + dt * (x * (b - z) - y);
        s.z = z + dt * (x * y - c * z);
      };
      break;
    case "rossler":
      raw = (s) => {
        const { x, y, z } = s;
        s.x = x + dt * (-y - z);
        s.y = y + dt * (x + a * y);
        s.z = z + dt * (b + z * (x - c));
      };
      break;
    case "aizawa":
      raw = (s) => {
        const { x, y, z } = s;
        s.x = x + dt * ((z - b) * x - d * y);
        s.y = y + dt * (d * x + (z - b) * y);
        s.z =
          z +
          dt *
            (c + a * z - (z * z * z) / 3 - (x * x + y * y) * (1 + 0.25 * z) + 0.1 * z * x * x * x);
      };
      break;
    case "thomas":
      raw = (s) => {
        const { x, y, z } = s;
        s.x = x + dt * (Math.sin(y) - a * x);
        s.y = y + dt * (Math.sin(z) - a * y);
        s.z = z + dt * (Math.sin(x) - a * z);
      };
      break;
    default:
      raw = (s) => {
        const { x, y, z } = s;
        s.x = x + dt * (-a * x - 4 * y - 4 * z - y * y);
        s.y = y + dt * (-a * y - 4 * z - 4 * x - z * z);
        s.z = z + dt * (-a * z - 4 * x - 4 * y - x * x);
      };
  }
  // a point that flies off to infinity (or turns to NaN) starts over, so one bad number can't spoil the rest
  return (s) => {
    raw(s);
    s.jumped = false;
    if (!(Math.abs(s.x) < 1e4 && Math.abs(s.y) < 1e4 && Math.abs(s.z) < 1e4)) {
      s.x = startX;
      s.y = startY;
      s.z = startZ;
      s.jumped = true;
    }
  };
}

/** A point started from the recipe's seed and run a while, so it has settled onto the attractor. Each shard (a slice of one picture's work, drawn by its own worker) starts from a different point. */
export function startOrbit(recipe: Recipe, shard = 0, extent = 0): Orbit {
  const rng = createRng(recipe.seed + shard * 7919);
  const info = FAMILY_INFO[recipe.family];
  const [sx, sy, sz] = info.start;
  const orbit: Orbit = {
    x: sx + between(rng, -1, 1) * info.spread,
    y: sy + between(rng, -1, 1) * info.spread,
    z: info.dim3 ? sz + between(rng, -1, 1) * info.spread : 0,
    color: 0.5,
    // a field point starts over on its first step
    age: info.kind === "field" ? 1e9 : 0,
    jumped: false,
    rng,
  };
  const step = makeStepper(recipe, extent);
  for (let i = 0; i < info.warm; i++) step(orbit);
  return orbit;
}

/** How the picture maps onto the pixels, and the reference sizes the color modes measure against. */
export interface View {
  width: number;
  height: number;
  cos: number;
  sin: number;
  centerU: number;
  centerV: number;
  /** pixels per unit of the picture */
  scale: number;
  radiusRef: number;
  speedRef: number;
  /** a flow field's points start over beyond this distance from the middle (it covers the frame, turned or not) */
  extent: number;
  /** the middle of a 3D shape, which the camera looks at and the mirrors turn around */
  center3: [number, number, number];
}

/** The camera for a recipe: yaw and pitch as cosines and sines. The 2D formulas have none. */
export function camera(recipe: Recipe): { cy: number; sy: number; cp: number; sp: number } {
  if (!FAMILY_INFO[recipe.family].dim3) return { cy: 1, sy: 0, cp: 0, sp: 1 }; // looking straight down: (x, y) as they are
  const yaw = (recipe.yaw * Math.PI) / 180;
  const pitch = (recipe.pitch * Math.PI) / 180;
  return { cy: Math.cos(yaw), sy: Math.sin(yaw), cp: Math.cos(pitch), sp: Math.sin(pitch) };
}

const quantile = (values: ArrayLike<number>, q: number) => {
  const sorted = Float64Array.from(values).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] as number;
};

/** The sampled points of a formula as (x, y, z) and the point one step before, every `stride` steps. */
function samplePoints(recipe: Recipe, samples: number): Float64Array {
  const info = FAMILY_INFO[recipe.family];
  const orbit = startOrbit(recipe);
  const step = makeStepper(recipe, 0);
  const out = new Float64Array(samples * 6);
  for (let i = 0; i < samples; i++) {
    for (let k = 1; k < info.stride; k++) step(orbit);
    out.set([orbit.x, orbit.y, orbit.z], i * 6 + 3);
    step(orbit);
    out.set([orbit.x, orbit.y, orbit.z], i * 6);
  }
  return out;
}

/** The middle of the sampled points (zero for a 2D formula). */
function middleOf(recipe: Recipe, points: Float64Array): [number, number, number] {
  if (!FAMILY_INFO[recipe.family].dim3) return [0, 0, 0];
  const count = points.length / 6;
  const sum: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) sum[k] = (sum[k] as number) + (points[i * 6 + k] as number);
  }
  return [sum[0] / count, sum[1] / count, sum[2] / count];
}

/** Works out the scale and center that fit the picture to the frame, from a sample of the formula. */
export function fitView(recipe: Recipe, width: number, height: number, samples = 20000): View {
  const info = FAMILY_INFO[recipe.family];
  const turn = (recipe.rotation * Math.PI) / 180;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);

  if (info.kind === "field") {
    const scale = (height * recipe.zoom) / (2 * FIELD_HALF_HEIGHT);
    const velocity = flowVelocity(recipe);
    const v: [number, number] = [0, 0];
    const rng = createRng(recipe.seed);
    const speeds: number[] = [];
    for (let i = 0; i < 2000; i++) {
      velocity(
        between(rng, -FIELD_HALF_HEIGHT, FIELD_HALF_HEIGHT),
        between(rng, -FIELD_HALF_HEIGHT, FIELD_HALF_HEIGHT),
        v,
      );
      speeds.push(Math.hypot(v[0], v[1]) * info.dt);
    }
    return {
      width,
      height,
      cos,
      sin,
      centerU: 0,
      centerV: 0,
      scale,
      radiusRef: FIELD_HALF_HEIGHT * 1.5,
      speedRef: Math.max(quantile(speeds, 0.9), 1e-6),
      extent: Math.hypot(width, height) / 2 / scale,
      center3: [0, 0, 0],
    };
  }

  const points = samplePoints(recipe, samples);
  const center3 = middleOf(recipe, points);
  const { cy, sy, cp, sp } = camera(recipe);
  const project = (x: number, y: number, z: number): [number, number] => {
    const qx = x - center3[0];
    const qy = y - center3[1];
    const qz = z - center3[2];
    return [qx * cy - qy * sy, (qx * sy + qy * cy) * sp + qz * cp];
  };
  const copies = Array.from({ length: recipe.symmetry }, (_, k) => [
    Math.cos((2 * Math.PI * k) / recipe.symmetry),
    Math.sin((2 * Math.PI * k) / recipe.symmetry),
  ]);
  const us: number[] = [];
  const vs: number[] = [];
  const radii: number[] = [];
  const speeds: number[] = [];
  for (let i = 0; i < samples; i++) {
    const at = i * 6;
    const [u, v] = project(
      points[at] as number,
      points[at + 1] as number,
      points[at + 2] as number,
    );
    const [pu, pv] = project(
      points[at + 3] as number,
      points[at + 4] as number,
      points[at + 5] as number,
    );
    speeds.push(Math.hypot(u - pu, v - pv));
    radii.push(Math.hypot(u, v));
    for (const [ck, sk] of copies as [number, number][]) {
      const rx = u * ck - v * sk;
      const ry = u * sk + v * ck;
      us.push(rx * cos - ry * sin);
      vs.push(rx * sin + ry * cos);
    }
  }
  // a flow's thin necks and tips hold few points but are part of the picture, so the fit takes in all of them
  const edge = info.kind === "ode" ? 0 : 0.01;
  const [u0, u1] = [quantile(us, edge), quantile(us, 1 - edge)];
  const [v0, v1] = [quantile(vs, edge), quantile(vs, 1 - edge)];
  const spanU = Math.max(u1 - u0, 1e-6);
  const spanV = Math.max(v1 - v0, 1e-6);
  return {
    width,
    height,
    cos,
    sin,
    centerU: (u0 + u1) / 2,
    centerV: (v0 + v1) / 2,
    scale: Math.min((width * 0.9) / spanU, (height * 0.9) / spanV) * recipe.zoom,
    radiusRef: Math.max(quantile(radii, 0.98), 1e-6),
    speedRef: Math.max(quantile(speeds, 0.9), 1e-6),
    extent: 0,
    center3,
  };
}

/** The light collected so far, four numbers per pixel side by side (so a landing touches one spot in memory): how many points landed there, then the red, green and blue they brought. */
export interface Canvas {
  width: number;
  height: number;
  data: Float32Array;
}

export function createCanvas(width: number, height: number): Canvas {
  return { width, height, data: new Float32Array(width * height * 4) };
}

/** Adds up the light from several canvases of the same size (the shards of one picture). */
export function mergeCanvases(canvases: Canvas[]): Canvas {
  const first = canvases[0] as Canvas;
  const merged = createCanvas(first.width, first.height);
  for (const canvas of canvases) {
    for (let i = 0; i < merged.data.length; i++) {
      merged.data[i] = (merged.data[i] as number) + (canvas.data[i] as number);
    }
  }
  return merged;
}

/** Moves the orbit `count` more steps, adding light to the canvas for every landing (and every symmetric copy). */
export function accumulate(
  canvas: Canvas,
  recipe: Recipe,
  view: View,
  orbit: Orbit,
  count: number,
): void {
  const { width, height, data } = canvas;
  const lut = paletteLut(recipe.palette, recipe.paletteShift);
  const copies = recipe.symmetry;
  const copyCos = new Float64Array(copies);
  const copySin = new Float64Array(copies);
  for (let k = 0; k < copies; k++) {
    copyCos[k] = Math.cos((2 * Math.PI * k) / copies);
    copySin[k] = Math.sin((2 * Math.PI * k) / copies);
  }
  const step = makeStepper(recipe, view.extent);
  const { cos, sin, centerU, centerV, scale, radiusRef, speedRef, center3 } = view;
  const { cy, sy, cp, sp } = camera(recipe);
  const dim3 = FAMILY_INFO[recipe.family].dim3;
  const halfW = width / 2;
  const halfH = height / 2;
  const mode = recipe.colorMode;

  let u = dim3 ? 0 : orbit.x;
  let v = dim3 ? 0 : orbit.y;
  if (dim3) {
    const qx = orbit.x - center3[0];
    const qy = orbit.y - center3[1];
    const qz = orbit.z - center3[2];
    u = qx * cy - qy * sy;
    v = (qx * sy + qy * cy) * sp + qz * cp;
  }
  let color = orbit.color;
  for (let i = 0; i < count; i++) {
    step(orbit);
    let nu = orbit.x;
    let nv = orbit.y;
    if (dim3) {
      const qx = orbit.x - center3[0];
      const qy = orbit.y - center3[1];
      const qz = orbit.z - center3[2];
      nu = qx * cy - qy * sy;
      nv = (qx * sy + qy * cy) * sp + qz * cp;
    }
    const du = orbit.jumped ? 0 : nu - u;
    const dv = orbit.jumped ? 0 : nv - v;
    u = nu;
    v = nv;

    let t: number;
    if (mode === "angle") t = Math.atan2(v, u) / (2 * Math.PI) + 0.5;
    else if (mode === "radius") t = Math.min(1, Math.hypot(u, v) / radiusRef);
    else if (mode === "speed") t = Math.min(1, Math.hypot(du, dv) / (speedRef * 1.5));
    else t = Math.atan2(dv, du) / (2 * Math.PI) + 0.5;
    color = color * 0.92 + t * 0.08; // drift toward the new value, so color flows instead of flickering
    const lutIndex = Math.min(255, Math.max(0, Math.floor(color * 256))) * 3;
    const r = lut[lutIndex] as number;
    const g = lut[lutIndex + 1] as number;
    const b = lut[lutIndex + 2] as number;

    for (let k = 0; k < copies; k++) {
      const ck = copyCos[k] as number;
      const sk = copySin[k] as number;
      const rx = u * ck - v * sk;
      const ry = u * sk + v * ck;
      const px = Math.floor(halfW + (rx * cos - ry * sin - centerU) * scale);
      const py = Math.floor(halfH + (rx * sin + ry * cos - centerV) * scale);
      if (px < 0 || py < 0 || px >= width || py >= height) continue;
      const at = (py * width + px) * 4;
      data[at] = (data[at] as number) + 1;
      data[at + 1] = (data[at + 1] as number) + r;
      data[at + 2] = (data[at + 2] as number) + g;
      data[at + 3] = (data[at + 3] as number) + b;
    }
  }
  orbit.color = color;
}

/** Turns the collected light into pixels: a log curve so faint trails and bright cores both show, colored by the average of what landed. */
export function toPixels(canvas: Canvas, recipe: Recipe, out: Uint8ClampedArray): void {
  const { data } = canvas;
  const size = data.length / 4;
  // brightness is scaled against a typical busy pixel, not the single busiest one, so a hot spot doesn't dim everything else
  let busiest = 0;
  let total = 0;
  let lit = 0;
  for (let i = 0; i < size; i++) {
    const d = data[i * 4] as number;
    if (d > 0) {
      lit++;
      total += d;
      if (d > busiest) busiest = d;
    }
  }
  const reference = Math.min(busiest, Math.max(1, (total / Math.max(lit, 1)) * 24));
  const knee = busiest > 0 ? (recipe.exposure * 20) / reference : 0;
  const norm = Math.log1p(reference * knee) || 1;
  const inverseGamma = 1 / recipe.gamma;
  for (let i = 0; i < size; i++) {
    const d = data[i * 4] as number;
    const o = i * 4;
    out[o + 3] = 255;
    if (d === 0) {
      out[o] = out[o + 1] = out[o + 2] = 0;
      continue;
    }
    const glow = Math.min(1, Math.log1p(d * knee) / norm) ** inverseGamma;
    const core = glow ** 4 * 0.25; // the brightest parts burn toward white
    out[o] = Math.min(255, (((data[o + 1] as number) / d) * glow + core) * 255);
    out[o + 1] = Math.min(255, (((data[o + 2] as number) / d) * glow + core) * 255);
    out[o + 2] = Math.min(255, (((data[o + 3] as number) / d) * glow + core) * 255);
  }
}

/** How much of the area it covers a recipe's orbit fills (0 to 1), or 0 if it flies apart. A dot, a ring or a single line fills almost none. */
export function fillOf(recipe: Recipe): number {
  const info = FAMILY_INFO[recipe.family];
  if (info.kind === "field") return 1;
  const points = samplePoints(recipe, 30000);
  const center3 = middleOf(recipe, points);
  const { cy, sy, cp, sp } = camera(recipe);
  const us: number[] = [];
  const vs: number[] = [];
  for (let i = 0; i < 30000; i++) {
    const x = points[i * 6] as number;
    const y = points[i * 6 + 1] as number;
    const z = points[i * 6 + 2] as number;
    if (!Number.isFinite(x + y + z)) return 0;
    const qx = x - center3[0];
    const qy = y - center3[1];
    const qz = z - center3[2];
    us.push(qx * cy - qy * sy);
    vs.push((qx * sy + qy * cy) * sp + qz * cp);
  }
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let i = 0; i < us.length; i++) {
    x0 = Math.min(x0, us[i] as number);
    x1 = Math.max(x1, us[i] as number);
    y0 = Math.min(y0, vs[i] as number);
    y1 = Math.max(y1, vs[i] as number);
  }
  if (x1 - x0 < 0.5 || y1 - y0 < 0.5) return 0;
  const cells = new Set<number>();
  const grid = 100;
  for (let i = 0; i < us.length; i++) {
    const cx = Math.min(grid - 1, Math.floor((((us[i] as number) - x0) / (x1 - x0)) * grid));
    const cyy = Math.min(grid - 1, Math.floor((((vs[i] as number) - y0) / (y1 - y0)) * grid));
    cells.add(cyy * grid + cx);
  }
  return cells.size / (grid * grid);
}

/** Whether a recipe makes a rich picture rather than a dot, a ring or a single line. */
export function isInteresting(recipe: Recipe): boolean {
  if (!recipe.params.every(Number.isFinite)) return false;
  return fillOf(recipe) > FAMILY_INFO[recipe.family].minFill;
}

const SYMMETRIES = [1, 1, 1, 1, 2, 2, 3, 3, 4, 5, 6, 8];

const round4 = (n: number) => Math.round(n * 10000) / 10000;

/** A fresh recipe from a seed: random formula and numbers (tried until the picture is rich), color, symmetry and tone. The same seed always gives the same recipe. */
export function randomRecipe(seed: number, rng: Rng = createRng(seed)): Recipe {
  for (let attempt = 0; ; attempt++) {
    const family = pick(rng, FAMILIES);
    const info = FAMILY_INFO[family];
    const recipe = recipeSchema.parse({
      seed,
      family,
      params: info.params.map((s) => (s ? round4(between(rng, s.low, s.high)) : 0)),
      symmetry: pick(rng, SYMMETRIES),
      zoom: 1,
      rotation: rng() < 0.5 ? 0 : Math.floor(rng() * 360),
      yaw: info.dim3 ? Math.floor(rng() * 360) : 0,
      pitch: info.dim3 ? Math.floor(between(rng, -60, 60)) : 0,
      exposure: Math.round(between(rng, 0.6, 3) * 100) / 100,
      gamma: Math.round(between(rng, 1.6, 2.8) * 100) / 100,
      colorMode: pick(rng, ["angle", "radius", "speed", "flow"] as const),
      palette: randomPalette(rng),
      paletteShift: 0,
    });
    // after many misses, accept the last one rather than loop forever
    if (attempt > 60 || isInteresting(recipe)) return recipe;
  }
}
