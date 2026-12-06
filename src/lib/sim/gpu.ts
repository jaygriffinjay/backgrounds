// The graphics-card side of the simulator: a Field holds the light for one picture of a given size and the points
// that draw it. A live view keeps one on screen; a still render makes a big one, fills it, and reads it back.

import { camera, fitView, flowAngle, type View } from "./attractor";
import { FAMILY_INFO, FIELD_LIFE } from "./families";
import { SHADER } from "./gpu-shaders";
import { paletteLut } from "./palette";
import { COLOR_MODES, FAMILIES, type Recipe } from "./recipe";

/** The graphics card, ready to use. */
export interface Gpu {
  device: GPUDevice;
  /** the format the page's canvases draw in */
  canvasFormat: GPUTextureFormat;
  /** the most bytes one buffer can hold: limits how large a picture can be made */
  maxBufferBytes: number;
}

let gpuPromise: Promise<Gpu | null> | undefined;
let gpuProblem: string | undefined;

/** Why there is no graphics card to use, if there isn't one (for showing to the person, who can often fix it). */
export function whyNoGpu(): string | undefined {
  return gpuProblem;
}

/** The graphics card, or null if this browser has no WebGPU. Set up once, then shared. */
export function getGpu(): Promise<Gpu | null> {
  gpuPromise ??= (async () => {
    if (!("gpu" in navigator)) {
      gpuProblem = window.isSecureContext
        ? "this browser doesn't offer WebGPU"
        : "WebGPU needs https or localhost, and this address isn't one";
      return null;
    }
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) {
      gpuProblem = "the browser found no graphics card to use (is hardware acceleration on?)";
      return null;
    }
    // ask for everything the card allows, since a large picture needs a large buffer
    const maxBufferBytes = Math.min(
      adapter.limits.maxBufferSize,
      adapter.limits.maxStorageBufferBindingSize,
    );
    const device = await adapter.requestDevice({
      requiredLimits: {
        maxBufferSize: adapter.limits.maxBufferSize,
        maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
      },
    });
    gpuProblem = undefined;
    device.lost.then((info) => {
      gpuProblem = `the graphics card was lost (${info.message || info.reason})`;
      gpuPromise = undefined; // try again next time
    });
    return { device, canvasFormat: navigator.gpu.getPreferredCanvasFormat(), maxBufferBytes };
  })().catch((error) => {
    gpuProblem = `WebGPU failed to start: ${(error as Error).message}`;
    return null;
  });
  return gpuPromise;
}

/** Whether a picture of this size fits in the card's buffers (16 bytes per pixel). */
export function fitsOnGpu(gpu: Gpu, width: number, height: number): boolean {
  return width * height * 16 <= gpu.maxBufferBytes;
}

interface Pipelines {
  init: GPUComputePipeline;
  hop: GPUComputePipeline;
  decay: GPUComputePipeline;
  findMax: GPUComputePipeline;
  draw: GPURenderPipeline;
}

const pipelineCache = new WeakMap<GPUDevice, Map<GPUTextureFormat, Pipelines>>();

function getPipelines(gpu: Gpu, format: GPUTextureFormat): Pipelines {
  const byFormat = pipelineCache.get(gpu.device) ?? new Map<GPUTextureFormat, Pipelines>();
  pipelineCache.set(gpu.device, byFormat);
  const cached = byFormat.get(format);
  if (cached) return cached;

  const { device } = gpu;
  const module = device.createShaderModule({ code: SHADER });
  const compute = (entryPoint: string) =>
    device.createComputePipeline({ layout: "auto", compute: { module, entryPoint } });
  const pipelines: Pipelines = {
    init: compute("init"),
    hop: compute("hop"),
    decay: compute("decay"),
    findMax: compute("findMax"),
    draw: device.createRenderPipeline({
      layout: "auto",
      vertex: { module, entryPoint: "vs" },
      fragment: { module, entryPoint: "fs", targets: [{ format }] },
      primitive: { topology: "triangle-list" },
    }),
  };
  byFormat.set(format, pipelines);
  return pipelines;
}

/** What one pass over the points needs to know besides the recipe. */
interface Pass {
  /** how many points hop */
  count: number;
  /** how many times each hops */
  hops: number;
  /** false to move the points without drawing (letting them settle onto the attractor first) */
  plot: boolean;
  /** how much of the light already collected stays: 1 keeps all of it, 0 clears it */
  keep: number;
}

const PARAM_BYTES = 160;
/** the most groups in one direction of a dispatch */
const MAX_GROUPS_X = 4096;

/** The light for one picture, and the points that draw it. */
export class Field {
  readonly width: number;
  readonly height: number;
  readonly count: number;
  private readonly gpu: Gpu;
  private readonly params: GPUBuffer;
  private readonly particles: GPUBuffer;
  private readonly accum: GPUBuffer;
  private readonly lut: GPUBuffer;
  private readonly maxd: GPUBuffer;
  private readonly groups = new Map<string, GPUBindGroup>();
  /** counts passes, so points that start over land somewhere new each time */
  private tick = 0;

  constructor(gpu: Gpu, width: number, height: number, count: number) {
    this.gpu = gpu;
    this.width = width;
    this.height = height;
    this.count = count;
    const { device } = gpu;
    const buffer = (size: number, usage: number) => device.createBuffer({ size, usage });
    const S = GPUBufferUsage.STORAGE;
    this.params = buffer(PARAM_BYTES, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    this.particles = buffer(count * 32, S);
    this.accum = buffer(width * height * 16, S | GPUBufferUsage.COPY_DST);
    this.lut = buffer(256 * 16, S | GPUBufferUsage.COPY_DST);
    this.maxd = buffer(16, S | GPUBufferUsage.COPY_DST);
  }

  destroy(): void {
    for (const b of [this.params, this.particles, this.accum, this.lut, this.maxd]) b.destroy();
  }

  private writeParams(recipe: Recipe, view: View, pass: Pass): void {
    const data = new ArrayBuffer(PARAM_BYTES);
    const f = new Float32Array(data);
    const u = new Uint32Array(data);
    f.set(recipe.params, 0);
    u[4] = FAMILIES.indexOf(recipe.family);
    u[5] = recipe.symmetry;
    u[6] = COLOR_MODES.indexOf(recipe.colorMode);
    u[7] = pass.plot ? 1 : 0;
    u[8] = this.width;
    u[9] = this.height;
    u[10] = pass.count;
    u[11] = pass.hops;
    f[12] = view.cos;
    f[13] = view.sin;
    f[14] = view.centerU;
    f[15] = view.centerV;
    f[16] = view.scale;
    f[17] = view.radiusRef;
    f[18] = view.speedRef;
    f[19] = pass.keep;
    f[20] = recipe.exposure;
    f[21] = 1 / recipe.gamma;
    u[22] = recipe.seed >>> 0;
    u[23] = this.tick++;
    const { cy, sy, cp, sp } = camera(recipe);
    const info = FAMILY_INFO[recipe.family];
    f[24] = cy;
    f[25] = sy;
    f[26] = cp;
    f[27] = sp;
    f[28] = info.dt;
    f.set(view.center3, 29);
    u[32] = FIELD_LIFE;
    f[33] = view.extent;
    u[34] = info.dim3 ? 1 : 0;
    f[35] = info.spread;
    f.set(info.start, 36);
    f[39] = flowAngle(recipe.seed);
    this.gpu.device.queue.writeBuffer(this.params, 0, data);

    const colors = paletteLut(recipe.palette, recipe.paletteShift);
    const padded = new Float32Array(256 * 4);
    for (let i = 0; i < 256; i++) {
      padded.set(colors.subarray(i * 3, i * 3 + 3), i * 4);
    }
    this.gpu.device.queue.writeBuffer(this.lut, 0, padded);
  }

  /** a bind group giving a pipeline the buffers it uses (an "auto" layout only has the ones the shader touches) */
  private bind(
    key: string,
    pipeline: GPUComputePipeline | GPURenderPipeline,
    bindings: number[],
  ): GPUBindGroup {
    const cached = this.groups.get(key);
    if (cached) return cached;
    const buffers: Record<number, GPUBuffer> = {
      0: this.params,
      1: this.particles,
      2: this.accum,
      3: this.lut,
      4: this.maxd,
    };
    const group = this.gpu.device.createBindGroup({
      layout: pipeline.getBindGroupLayout(0),
      entries: bindings.map((binding) => ({
        binding,
        resource: { buffer: buffers[binding] as GPUBuffer },
      })),
    });
    this.groups.set(key, group);
    return group;
  }

  /** grid size for `threads` threads in groups of `size` (a dispatch can't be more than 65535 groups in a row) */
  private grid(threads: number, size: number): [number, number] {
    const groups = Math.ceil(threads / size);
    const x = Math.min(groups, MAX_GROUPS_X);
    return [x, Math.ceil(groups / x)];
  }

  /** Clears the light, places the points from the recipe's seed and lets them settle onto the attractor. */
  reset(recipe: Recipe, view: View): void {
    const { device } = this.gpu;
    const p = getPipelines(this.gpu, this.gpu.canvasFormat);
    this.writeParams(recipe, view, { count: this.count, hops: 0, plot: false, keep: 1 });
    let encoder = device.createCommandEncoder();
    encoder.clearBuffer(this.accum);
    let pass = encoder.beginComputePass();
    pass.setPipeline(p.init);
    pass.setBindGroup(0, this.bind("init", p.init, [0, 1]));
    pass.dispatchWorkgroups(...this.grid(this.count, 64));
    pass.end();
    device.queue.submit([encoder.finish()]);

    const warm = FAMILY_INFO[recipe.family].warm;
    if (warm === 0) return;
    this.writeParams(recipe, view, { count: this.count, hops: warm, plot: false, keep: 1 });
    encoder = device.createCommandEncoder();
    pass = encoder.beginComputePass();
    pass.setPipeline(p.hop);
    pass.setBindGroup(0, this.bind("hop", p.hop, [0, 1, 2, 3]));
    pass.dispatchWorkgroups(...this.grid(this.count, 64));
    pass.end();
    device.queue.submit([encoder.finish()]);
  }

  /** Every point hops `hops` more times, first fading the light already there to `keep` of what it was. */
  hop(recipe: Recipe, view: View, hops: number, keep: number): void {
    const { device } = this.gpu;
    const p = getPipelines(this.gpu, this.gpu.canvasFormat);
    this.writeParams(recipe, view, { count: this.count, hops, plot: true, keep });
    const encoder = device.createCommandEncoder();
    this.encodeHop(encoder, p, keep < 1);
    device.queue.submit([encoder.finish()]);
  }

  private encodeHop(encoder: GPUCommandEncoder, p: Pipelines, fade: boolean): void {
    const pass = encoder.beginComputePass();
    if (fade) {
      pass.setPipeline(p.decay);
      pass.setBindGroup(0, this.bind("decay", p.decay, [0, 2]));
      pass.dispatchWorkgroups(...this.grid(this.width * this.height * 4, 256));
    }
    pass.setPipeline(p.hop);
    pass.setBindGroup(0, this.bind("hop", p.hop, [0, 1, 2, 3]));
    pass.dispatchWorkgroups(...this.grid(this.count, 64));
    pass.end();
  }

  /** Draws the light into a texture (the screen's canvas, or a picture to read back). */
  draw(
    recipe: Recipe,
    view: View,
    target: GPUTexture,
    encoder?: GPUCommandEncoder,
  ): GPUCommandBuffer | undefined {
    const { device } = this.gpu;
    const p = getPipelines(this.gpu, target.format);
    this.writeParams(recipe, view, { count: this.count, hops: 0, plot: false, keep: 1 });
    device.queue.writeBuffer(this.maxd, 0, new Uint32Array(4));
    const own = encoder ?? device.createCommandEncoder();
    const find = own.beginComputePass();
    find.setPipeline(p.findMax);
    find.setBindGroup(0, this.bind(`findMax-${target.format}`, p.findMax, [0, 2, 4]));
    find.dispatchWorkgroups(...this.grid(this.width * this.height, 256));
    find.end();
    const render = own.beginRenderPass({
      colorAttachments: [
        { view: target.createView(), loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 1] },
      ],
    });
    render.setPipeline(p.draw);
    render.setBindGroup(0, this.bind(`draw-${target.format}`, p.draw, [0, 2, 4]));
    render.draw(3);
    render.end();
    if (encoder) return undefined;
    const commands = own.finish();
    device.queue.submit([commands]);
    return commands;
  }
}

/** Draws a recipe at full size and returns the pixels: many rounds of every point hopping, then the light turned into color. */
export async function renderStillGpu(
  gpu: Gpu,
  recipe: Recipe,
  width: number,
  height: number,
  totalHops: number,
  onProgress: (progress: number) => void,
): Promise<Uint8ClampedArray> {
  const { device } = gpu;
  const count = 1 << 20;
  const hopsPerRound = 64;
  const field = new Field(gpu, width, height, count);
  try {
    const view = fitView(recipe, width, height);
    field.reset(recipe, view);
    // totalHops counts landings; every hop lands once per mirror, so more mirrors need fewer hops
    const rounds = Math.max(1, Math.ceil(totalHops / recipe.symmetry / (count * hopsPerRound)));
    for (let round = 0; round < rounds; round++) {
      field.hop(recipe, view, hopsPerRound, 1);
      // wait now and then, so the card is never handed minutes of work at once (which can make the browser drop it)
      if (round % 4 === 3 || round === rounds - 1) {
        await device.queue.onSubmittedWorkDone();
        onProgress((round + 1) / rounds);
      }
    }

    const texture = device.createTexture({
      size: [width, height],
      format: "rgba8unorm",
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
    });
    const rowBytes = Math.ceil((width * 4) / 256) * 256; // rows in a copy must start on 256-byte steps
    const readback = device.createBuffer({
      size: rowBytes * height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    });
    const encoder = device.createCommandEncoder();
    field.draw(recipe, view, texture, encoder);
    encoder.copyTextureToBuffer({ texture }, { buffer: readback, bytesPerRow: rowBytes }, [
      width,
      height,
    ]);
    device.queue.submit([encoder.finish()]);
    await readback.mapAsync(GPUMapMode.READ);
    const mapped = new Uint8Array(readback.getMappedRange());
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      pixels.set(mapped.subarray(y * rowBytes, y * rowBytes + width * 4), y * width * 4);
    }
    readback.unmap();
    readback.destroy();
    texture.destroy();
    return pixels;
  } finally {
    field.destroy();
  }
}
