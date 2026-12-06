import type { Family } from "./recipe";

/** One of a formula's numbers: its name, the range a slider may cover, and the narrower range a random roll picks from. */
export interface ParamSpec {
  name: string;
  min: number;
  max: number;
  low: number;
  high: number;
}

/** How a formula moves a point: a map hops it (x, y) to (x, y); a flow nudges (x, y, z) along a current in tiny steps; a field carries it through a swirling 2D current and starts it again now and then. */
export type FamilyKind = "map" | "ode" | "field";

export interface FamilyInfo {
  label: string;
  group: "Maps" | "Flows" | "Field";
  kind: FamilyKind;
  /** drawn from a chosen angle (yaw and pitch) */
  dim3: boolean;
  /** the four numbers; null where the formula has fewer */
  params: [ParamSpec | null, ParamSpec | null, ParamSpec | null, ParamSpec | null];
  /** the numbers of the first picture shown for this formula */
  home: [number, number, number, number];
  /** the size of one step of a flow or field */
  dt: number;
  /** how many hops a new point makes, unseen, to settle onto the attractor */
  warm: number;
  /** every this-many hops is sampled when checking or fitting a picture (a flow's neighbors are almost the same point) */
  stride: number;
  /** how much of the area a picture must fill to count as rich */
  minFill: number;
  /** where points start, and how far from there */
  start: [number, number, number];
  spread: number;
}

const spec = (name: string, min: number, max: number, low = min, high = max): ParamSpec => ({
  name,
  min,
  max,
  low,
  high,
});

const classic = (a: number, b: number, c: number, d: number) => ({
  params: [
    spec("a", -3, 3, -2.5, 2.5),
    spec("b", -3, 3, -2.5, 2.5),
    spec("c", -3, 3, -1.6, 1.6),
    spec("d", -3, 3, -1.6, 1.6),
  ] as FamilyInfo["params"],
  home: [a, b, c, d] as FamilyInfo["home"],
});

const MAP: Omit<FamilyInfo, "label" | "group" | "params" | "home"> = {
  kind: "map",
  dim3: false,
  dt: 0,
  warm: 200,
  stride: 1,
  minFill: 0.15,
  start: [0, 0, 0],
  spread: 1,
};
const FLOW = { kind: "ode", dim3: true, warm: 2000, stride: 10, minFill: 0.03 } as const;

export const FAMILY_INFO: Record<Family, FamilyInfo> = {
  clifford: { label: "Clifford", group: "Maps", ...MAP, ...classic(-1.4, 1.6, 1.0, 0.7) },
  dejong: {
    label: "Peter de Jong",
    group: "Maps",
    ...MAP,
    params: [spec("a", -3, 3), spec("b", -3, 3), spec("c", -3, 3), spec("d", -3, 3)],
    home: [1.4, -2.3, 2.4, -2.1],
  },
  svensson: { label: "Svensson", group: "Maps", ...MAP, ...classic(1.5, -1.8, 1.6, 0.9) },
  gumowski: {
    label: "Gumowski–Mira",
    group: "Maps",
    ...MAP,
    start: [0, 0.5, 0],
    spread: 0.3,
    params: [
      spec("mu", -1, 1, -0.95, 0.95),
      spec("alpha", -0.05, 0.05, 0, 0.03),
      spec("sigma", 0, 0.2, 0.01, 0.1),
      null,
    ],
    home: [-0.496, 0.008, 0.05, 0],
  },
  ikeda: {
    label: "Ikeda",
    group: "Maps",
    ...MAP,
    start: [0.1, 0.1, 0],
    spread: 0.3,
    params: [
      spec("u", 0.5, 1, 0.7, 0.95),
      spec("a", 0, 2, 0.2, 1.0),
      spec("b", 0, 12, 3, 9),
      spec("c", 0.2, 2, 0.6, 1.2),
    ],
    home: [0.9, 0.4, 6, 1],
  },
  hopalong: {
    label: "Hopalong",
    group: "Maps",
    ...MAP,
    spread: 0.5,
    params: [spec("a", 0, 12, 1, 10), spec("b", 0, 12, 0.5, 10), spec("c", 0, 12, 0.5, 10), null],
    home: [7.17, 8.44, 2.57, 0],
  },
  lorenz: {
    label: "Lorenz",
    group: "Flows",
    ...FLOW,
    dt: 0.005,
    start: [1, 1, 25],
    spread: 5,
    params: [
      spec("sigma", 5, 15, 8, 12),
      spec("rho", 20, 50, 24, 40),
      spec("beta", 1, 5, 2, 3.2),
      null,
    ],
    home: [10, 28, 2.667, 0],
  },
  rossler: {
    label: "Rössler",
    group: "Flows",
    ...FLOW,
    dt: 0.02,
    start: [1, 1, 1],
    spread: 1,
    params: [
      spec("a", 0.1, 0.4, 0.15, 0.3),
      spec("b", 0.1, 0.5, 0.15, 0.4),
      spec("c", 3, 10, 4, 9),
      null,
    ],
    home: [0.2, 0.2, 5.7, 0],
  },
  aizawa: {
    label: "Aizawa",
    group: "Flows",
    ...FLOW,
    dt: 0.01,
    start: [0.1, 0, 0],
    spread: 0.1,
    params: [
      spec("a", 0.7, 1.2, 0.85, 1.05),
      spec("b", 0.4, 1, 0.6, 0.8),
      spec("c", 0.3, 0.9, 0.5, 0.7),
      spec("d", 2.5, 5, 3, 4.2),
    ],
    home: [0.95, 0.7, 0.6, 3.5],
  },
  thomas: {
    label: "Thomas",
    group: "Flows",
    ...FLOW,
    dt: 0.05,
    start: [1, 1, 0],
    spread: 1,
    params: [spec("b", 0.12, 0.22, 0.15, 0.21), null, null, null],
    home: [0.208, 0, 0, 0],
  },
  halvorsen: {
    label: "Halvorsen",
    group: "Flows",
    ...FLOW,
    dt: 0.005,
    start: [-1.48, -1.51, 2.04],
    spread: 0.5,
    params: [spec("a", 1.3, 2.2, 1.6, 2), null, null, null],
    home: [1.89, 0, 0, 0],
  },
  flow: {
    label: "Flow field",
    group: "Field",
    kind: "field",
    dim3: false,
    dt: 0.05,
    warm: 0,
    stride: 1,
    minFill: 0,
    start: [0, 0, 0],
    spread: 0,
    params: [
      spec("scale", 0.5, 5, 1.2, 3.5),
      spec("curl", -1.7, 1.7, -1.4, 1.4),
      spec("spread", 0, 2, 0, 1.2),
      spec("drift", -10, 10, -3, 3),
    ],
    home: [2, 1.2, 0.4, 0],
  },
};

/** Half the frame's height in a flow field's own units, so the same field fills the frame at any size. */
export const FIELD_HALF_HEIGHT = 3;
/** how many steps a point of a flow field travels before it starts again somewhere new */
export const FIELD_LIFE = 300;

/** Which of the four numbers a formula uses. */
export function paramSpecs(family: Family): { index: number; spec: ParamSpec }[] {
  return FAMILY_INFO[family].params.flatMap((s, index) => (s ? [{ index, spec: s }] : []));
}

/** The numbers wobbled a little (about 1% of each one's range): stays close to the picture you like, but different. Numbers the formula doesn't use stay as they are. */
export function nudgeParams(
  family: Family,
  params: [number, number, number, number],
  random: () => number = Math.random,
): [number, number, number, number] {
  return params.map((p, i) => {
    const spec = FAMILY_INFO[family].params[i];
    if (!spec) return p;
    const wobble = (random() - 0.5) * 0.02 * (spec.max - spec.min);
    return Math.round(Math.min(spec.max, Math.max(spec.min, p + wobble)) * 10000) / 10000;
  }) as [number, number, number, number];
}
