import { Check, Dices, ExternalLink, Save } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { backgroundCss } from "@/lib/color";
import type { Look } from "@/lib/look";
import { type MosaicGrid, QUALITIES, renderLightCanvas, renderLookCanvas } from "@/lib/sim/export";
import { cn } from "@/lib/utils";
import styles from "./mosaic.module.css";

/** The longest side of a tile's preview, in pixels. */
const PREVIEW_SIDE = 640;
const PREVIEW_HOPS = 40_000_000;
const PREVIEW_CPU_HOPS = 6_000_000;

// the previews are drawn one at a time, so sixteen of them never ask the graphics card for sixteen pictures at once
let queue: Promise<unknown> = Promise.resolve();
const enqueue = <T,>(task: () => Promise<T>): Promise<T> => {
  const run = queue.then(task, task);
  queue = run.catch(() => {});
  return run;
};

interface MosaicProps {
  grid: MosaicGrid;
  /** one look per tile, row by row */
  looks: Look[];
  /** one picture: the tiles share this look's colors, and backdrop, which runs across the whole board */
  joined?: Look;
  /** whether a look has already been saved to the library from this mosaic */
  isSaved: (look: Look) => boolean;
  onOpen: (index: number) => void;
  onSave: (index: number) => void;
  onReroll: (index: number) => void;
  /** fills the page with just the board (no browser fullscreen) */
  fullscreen?: boolean;
  /** a line shown over the board in fullscreen, such as a save in progress */
  message?: string;
  /** what is shown over the board, such as the hotkey list */
  children?: ReactNode;
  className?: string;
}

/** A grid of pictures, each its own look. Previews are small and quick; saving draws them all at full size. */
export function Mosaic({
  grid,
  looks,
  joined,
  isSaved,
  onOpen,
  onSave,
  onReroll,
  fullscreen,
  message,
  children,
  className,
}: MosaicProps) {
  return (
    <section
      className={cn(styles.root, className)}
      aria-label="Mosaic"
      data-fullscreen={fullscreen || undefined}
    >
      <div
        className={styles.board}
        // the one pair of values CSS can't know: how many tiles across and down
        style={
          {
            "--cols": grid.cols,
            "--rows": grid.rows,
            "--backdrop": joined ? backgroundCss(joined.backdrop) : undefined,
          } as React.CSSProperties
        }
        data-joined={joined ? true : undefined}
      >
        {looks.map((look, i) => (
          <Tile
            // biome-ignore lint/suspicious/noArrayIndexKey: a tile is its place on the board
            key={i}
            look={look}
            light={!!joined}
            grid={grid}
            saved={isSaved(look)}
            onOpen={() => onOpen(i)}
            onSave={() => onSave(i)}
            onReroll={() => onReroll(i)}
          />
        ))}
        {children}
      </div>
      {fullscreen && (
        <p className={styles.hud} data-visible={message ? true : undefined}>
          {message ??
            "Click a picture to open it · S save the mosaic · N shuffle · ← → boards · ? keys · Esc leave"}
        </p>
      )}
    </section>
  );
}

interface TileProps {
  look: Look;
  /** draw only the light (to be screened over the board's one backdrop) */
  light: boolean;
  grid: MosaicGrid;
  saved: boolean;
  onOpen: () => void;
  onSave: () => void;
  onReroll: () => void;
}

/** One picture of the board: drawn small, again whenever its look changes. */
function Tile({ look, light, grid, saved, onOpen, onSave, onReroll }: TileProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // a tile has the shape the same part of a saved picture would have
  const full = QUALITIES["4K"] as NonNullable<(typeof QUALITIES)["4K"]>;
  const aspect = full.width / grid.cols / (full.height / grid.rows);
  const width = Math.max(16, Math.round(aspect >= 1 ? PREVIEW_SIDE : PREVIEW_SIDE * aspect));
  const height = Math.max(16, Math.round(aspect >= 1 ? PREVIEW_SIDE / aspect : PREVIEW_SIDE));
  const key = light ? JSON.stringify(look.recipe) : JSON.stringify(look);

  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` is the look's content; `look` itself changes identity without changing the picture
  useEffect(() => {
    let current = true;
    enqueue(async () => {
      if (!current) return;
      const quality = { width, height, gpuHops: PREVIEW_HOPS, cpuHops: PREVIEW_CPU_HOPS };
      const drawn = light
        ? await renderLightCanvas(look.recipe, quality)
        : await renderLookCanvas(look, quality);
      if (!current) return;
      const target = canvas.current;
      if (!target) return;
      target.width = width;
      target.height = height;
      target.getContext("2d")?.drawImage(drawn, 0, 0);
    }).catch(() => {});
    return () => {
      current = false;
    };
  }, [key, light, width, height]);

  return (
    <div className={styles.tile}>
      <button
        type="button"
        className={styles.pick}
        aria-label="Open in the editor"
        title="Open in the editor"
        onClick={onOpen}
      >
        <canvas
          ref={canvas}
          className={styles.canvas}
          width={width}
          height={height}
          data-light={light || undefined}
        />
      </button>
      {saved && (
        <span className={styles.saved} title="Saved to the library">
          <Check />
        </span>
      )}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.action}
          aria-label="Save to the library"
          title="Save to the library"
          onClick={onSave}
        >
          <Save />
        </button>
        <button
          type="button"
          className={styles.action}
          aria-label="Reroll this picture"
          title="Reroll this picture"
          onClick={onReroll}
        >
          <Dices />
        </button>
        <button
          type="button"
          className={styles.action}
          aria-label="Open in the editor"
          title="Open in the editor"
          onClick={onOpen}
        >
          <ExternalLink />
        </button>
      </div>
    </div>
  );
}
