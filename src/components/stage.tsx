import { type ReactNode, type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { backgroundCss } from "@/lib/color";
import { drawText } from "@/lib/compose";
import { loadFont } from "@/lib/google-fonts";
import type { Look, TextLayer } from "@/lib/look";
import type { Recipe } from "@/lib/sim/recipe";
import { type Backend, SimCanvas, type SimCanvasHandle } from "./sim-canvas";
import styles from "./stage.module.css";

const WIDTH = 1280;
const HEIGHT = 720;

/** What the page can ask of the stage. */
export interface StageHandle {
  /** The recipe as it is right now: while playing, the numbers have drifted from the ones the page gave. */
  snapshot: () => Recipe;
  /** Fills the page with just the picture, or goes back. */
  toggleFullscreen: () => void;
  isFullscreen: () => boolean;
  exitFullscreen: () => void;
}

interface StageProps {
  look: Look;
  playing: boolean;
  speed: number;
  trails: number;
  /** a line to show over the picture (such as "Saving 4K: 40%") when the controls aren't in view */
  message?: string;
  /** the hotkeys, shown briefly in fullscreen */
  hint?: string;
  onBackend?: (backend: Backend) => void;
  onFullscreenChange?: (fullscreen: boolean) => void;
  /** laid over the picture, fullscreen or not (the hotkey list) */
  children?: ReactNode;
  ref?: Ref<StageHandle>;
}

/** The picture: backdrop, the live simulation screened over it, and the words on top. It can fill the screen on its own. */
export function Stage({
  look,
  playing,
  speed,
  trails,
  message,
  hint,
  onBackend,
  onFullscreenChange,
  children,
  ref,
}: StageProps) {
  const root = useRef<HTMLDivElement>(null);
  const simulation = useRef<SimCanvasHandle>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [active, setActive] = useState(true);
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // "Fullscreen" fills the page with the picture rather than switching the browser to fullscreen, so nothing about the window changes
  const fullscreenNow = useRef(false);
  const setFull = (on: boolean) => {
    fullscreenNow.current = on;
    setFullscreen(on);
    onFullscreenChange?.(on);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: setFull only uses refs and setters
  useImperativeHandle(
    ref,
    () => ({
      snapshot: () => simulation.current?.snapshot() ?? look.recipe,
      toggleFullscreen: () => setFull(!fullscreenNow.current),
      isFullscreen: () => fullscreenNow.current,
      exitFullscreen: () => setFull(false),
    }),
    [look.recipe],
  );

  // the hint and cursor appear when the mouse moves (or a message arrives), and fade away after a moment
  const wake = () => {
    setActive(true);
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => setActive(false), 2500);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: wake only when a new message arrives
  useEffect(() => {
    if (message) wake();
  }, [message]);
  // a listener on the element itself (it isn't a control, so it gets no handler prop)
  // biome-ignore lint/correctness/useExhaustiveDependencies: wake only reads refs and a setter
  useEffect(() => {
    const element = root.current;
    element?.addEventListener("mousemove", wake);
    return () => {
      element?.removeEventListener("mousemove", wake);
      clearTimeout(idleTimer.current);
    };
  }, []);

  return (
    <div
      ref={root}
      className={styles.root}
      data-fullscreen={fullscreen || undefined}
      data-idle={!active || undefined}
    >
      <div
        className={styles.frame}
        // the one value CSS can't know: the backdrop the look chose
        style={{ "--backdrop": backgroundCss(look.backdrop) } as React.CSSProperties}
      >
        <SimCanvas
          ref={simulation}
          className={styles.simulation}
          recipe={look.recipe}
          playing={playing}
          speed={speed}
          trails={trails}
          onBackend={onBackend}
        />
        <Words text={look.text} />
      </div>
      {children}
      {fullscreen && (
        <div className={styles.hud} data-visible={(active && !!(message || hint)) || undefined}>
          {message && <p className={styles.message}>{message}</p>}
          {hint && <p className={styles.hint}>{hint}</p>}
        </div>
      )}
    </div>
  );
}

/** The words over the picture, drawn by the same code that draws them in the saved image. */
function Words({ text }: { text: TextLayer }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { enabled, content, family, weight, tracking, size, y, color } = text;

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    if (!enabled || !content.trim()) {
      ctx.clearRect(0, 0, WIDTH, HEIGHT);
      return;
    }
    let current = true;
    // the old words stay until the new font has arrived, so the title never flashes in a fallback font
    loadFont(family, weight, content).then(() => {
      if (!current) return;
      ctx.clearRect(0, 0, WIDTH, HEIGHT);
      drawText(ctx, WIDTH, HEIGHT, { enabled, content, family, weight, tracking, size, y, color });
    });
    return () => {
      current = false;
    };
  }, [enabled, content, family, weight, tracking, size, y, color]);

  return <canvas ref={canvas} className={styles.words} width={WIDTH} height={HEIGHT} />;
}
