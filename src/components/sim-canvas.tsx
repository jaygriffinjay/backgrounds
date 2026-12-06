import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { fitView, isInteresting, type View } from "@/lib/sim/attractor";
import { createDrift, type Drift, stepDrift } from "@/lib/sim/drift";
import { Field, getGpu } from "@/lib/sim/gpu";
import type { Recipe } from "@/lib/sim/recipe";
import { startRender } from "@/lib/sim/render-client";
import { cn } from "@/lib/utils";
import styles from "./sim-canvas.module.css";

/** What the page can ask of the drawing. */
export interface SimCanvasHandle {
  /** The recipe as it is right now: while playing, the numbers have drifted from the ones the page gave. */
  snapshot: () => Recipe;
}

export type Backend = "gpu" | "cpu";

interface SimCanvasProps {
  recipe: Recipe;
  /** true to run the simulation: the four numbers drift and the picture moves (graphics card only) */
  playing: boolean;
  /** how fast the numbers drift */
  speed: number;
  /** how much of the last frame stays when playing, 0 to 1: higher leaves longer trails */
  trails: number;
  /** called once, with how the picture is being drawn */
  onBackend?: (backend: Backend) => void;
  /** called as a still fills in, 0 to 1 */
  onProgress?: (progress: number) => void;
  ref?: Ref<SimCanvasHandle>;
  className?: string;
}

const WIDTH = 1280;
const HEIGHT = 720;
/** how many points hop at once in the live view */
const POINTS = 1 << 20;
/** a still is finished after this many hops, spread over all the points */
const STILL_HOPS = 150_000_000;
/** how often (in frames) the fit to the frame is worked out again while playing */
const REFIT_EVERY = 10;
/** how often (in frames) a playing picture is checked for having gone dull */
const GUARD_EVERY = 20;

/** The recipe, drawn live. On a graphics card it can play as a simulation; without one it draws stills on the CPU. */
export function SimCanvas({
  recipe,
  playing,
  speed,
  trails,
  onBackend,
  onProgress,
  ref,
  className,
}: SimCanvasProps) {
  const [backend, setBackend] = useState<Backend>();
  const latest = useRef({ recipe, playing, speed, trails, onProgress });
  latest.current = { recipe, playing, speed, trails, onProgress };
  const current = useRef<Recipe>(recipe);
  // the last numbers that made a rich picture while playing: what pausing falls back to if the drift has wandered somewhere dull
  const lastGood = useRef<Recipe["params"]>(recipe.params);
  const canvas = useRef<HTMLCanvasElement>(null);

  useImperativeHandle(
    ref,
    () => ({
      snapshot: () =>
        isInteresting(current.current)
          ? current.current
          : { ...current.current, params: [...lastGood.current] as Recipe["params"] },
    }),
    [],
  );

  useEffect(() => {
    let cancelled = false;
    getGpu().then((gpu) => {
      if (cancelled) return;
      const chosen = gpu ? "gpu" : "cpu";
      setBackend(chosen);
      onBackend?.(chosen);
    });
    return () => {
      cancelled = true;
    };
  }, [onBackend]);

  // the graphics card: one loop that draws a frame at a time
  useEffect(() => {
    if (backend !== "gpu" || !canvas.current) return;
    const element = canvas.current;
    let stopped = false;
    let frame = 0;
    let cleanup = () => {};

    getGpu().then((gpu) => {
      const context = element.getContext("webgpu");
      if (!gpu || !context || stopped) return;
      context.configure({
        device: gpu.device,
        format: gpu.canvasFormat,
        alphaMode: "opaque",
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
      });
      const field = new Field(gpu, WIDTH, HEIGHT, POINTS);
      cleanup = () => {
        field.destroy();
        context.unconfigure();
      };

      let drawnKey = "";
      let toneKey = "";
      let view: View | undefined;
      let hopsDone = 0;
      let drift: Drift | undefined;
      let driftSource: Recipe["params"] | undefined;
      let wasPlaying = false;
      let lastTime = performance.now();
      let frames = 0;
      // how many hops each point makes per frame: raised while the card keeps up, lowered when it can't
      let hopsPerFrame = 8;

      const loop = (now: number) => {
        if (stopped) return;
        const { recipe: base, playing: play, speed: driftSpeed, trails: keep } = latest.current;

        if (play) {
          // start (or start over) from the recipe's numbers: when playing begins, or when a new picture is chosen mid-play
          if (!wasPlaying || !drift || base.params !== driftSource) {
            drift = createDrift(base.params, base.seed, base.family);
            driftSource = base.params;
            lastGood.current = base.params;
            wasPlaying = true;
            view = undefined;
            drawnKey = "";
          }
          stepDrift(drift, Math.min((now - lastTime) / 1000, 0.1), driftSpeed);
          // every so often, check the picture is still a rich one; if the numbers have wandered somewhere dull, turn back
          if (frames % GUARD_EVERY === GUARD_EVERY - 1) {
            const candidate: Recipe = { ...base, params: [...drift.params] };
            if (isInteresting(candidate)) {
              lastGood.current = candidate.params;
            } else {
              drift.params = [...lastGood.current];
              drift.velocity = drift.velocity.map((v) => -v * 0.5) as Drift["velocity"];
            }
          }
          const live: Recipe = { ...base, params: [...drift.params] };
          current.current = live;
          if (!view || frames % REFIT_EVERY === 0) {
            const fitted = fitView(live, WIDTH, HEIGHT, 4000);
            // ease toward the new fit, so the picture never jumps
            view = view
              ? {
                  ...fitted,
                  centerU: view.centerU + (fitted.centerU - view.centerU) * 0.2,
                  centerV: view.centerV + (fitted.centerV - view.centerV) * 0.2,
                  scale: view.scale + (fitted.scale - view.scale) * 0.2,
                }
              : fitted;
          }
          if (drawnKey !== "live") {
            field.reset(live, view);
            drawnKey = "live";
          }
          const frameMs = now - lastTime;
          if (frames > 5) {
            hopsPerFrame =
              frameMs > 22 ? Math.max(1, hopsPerFrame * 0.9) : Math.min(16, hopsPerFrame + 0.2);
          }
          field.hop(live, view, Math.round(hopsPerFrame), keep);
          field.draw(live, view, context.getCurrentTexture());
          latest.current.onProgress?.(1);
          frames++;
        } else {
          if (wasPlaying) {
            wasPlaying = false;
            drift = undefined;
            drawnKey = "";
          }
          current.current = base;
          // exposure and gamma only change how the light is shown; everything else changes the light itself
          const { exposure, gamma, ...shape } = base;
          const key = JSON.stringify(shape);
          const tone = `${exposure}/${gamma}`;
          let changed = false;
          if (key !== drawnKey || !view) {
            view = fitView(base, WIDTH, HEIGHT);
            field.reset(base, view);
            drawnKey = key;
            hopsDone = 0;
            changed = true;
          }
          // every hop plots once per mirror, so more mirrors need fewer hops to fill the picture in equally
          if (hopsDone < STILL_HOPS / base.symmetry) {
            field.hop(base, view, 16, 1);
            hopsDone += POINTS * 16;
            latest.current.onProgress?.(Math.min(1, (hopsDone * base.symmetry) / STILL_HOPS));
            changed = true;
          }
          if (changed || tone !== toneKey) {
            field.draw(base, view, context.getCurrentTexture());
            toneKey = tone;
          }
          frames = 0;
        }
        lastTime = now;
        frame = requestAnimationFrame(loop);
      };
      frame = requestAnimationFrame(loop);
    });

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      cleanup();
    };
  }, [backend]);

  // the CPU fallback: stills only, drawn again whenever the recipe changes
  const key = JSON.stringify(recipe);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` is the recipe's content, so a new recipe object with the same numbers doesn't restart the drawing
  useEffect(() => {
    if (backend !== "cpu") return;
    const timer = setTimeout(() => {
      const context = canvas.current?.getContext("2d");
      render = startRender(
        { recipe, width: WIDTH, height: HEIGHT, iterations: 60_000_000, live: true },
        (pixels, done) => {
          context?.putImageData(
            new ImageData(pixels as Uint8ClampedArray<ArrayBuffer>, WIDTH, HEIGHT),
            0,
            0,
          );
          latest.current.onProgress?.(done);
        },
      );
    }, 120);
    let render: ReturnType<typeof startRender> | undefined;
    return () => {
      clearTimeout(timer);
      render?.cancel();
    };
  }, [backend, key]);

  if (!backend) return <div className={cn(styles.canvas, className)} />;
  return (
    <canvas
      // a canvas can only ever be used by one kind of drawing, so each kind gets its own
      key={backend}
      ref={canvas}
      className={cn(styles.canvas, className)}
      width={WIDTH}
      height={HEIGHT}
    />
  );
}
