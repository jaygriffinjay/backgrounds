import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Dices,
  ExternalLink,
  Save,
  Trash2,
} from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import type { Look } from "@/lib/look";
import { type MosaicGrid, QUALITIES, renderLookCanvas, withoutText } from "@/lib/sim/export";
import { cn } from "@/lib/utils";
import styles from "./mosaic.module.css";
import { Muted } from "./typography";
import { Button } from "./ui/button";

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
  onGrid: (grid: MosaicGrid) => void;
  /** one look per tile, row by row */
  looks: Look[];
  /** whether a look has already been saved to the library from this mosaic */
  isSaved: (look: Look) => boolean;
  /** which board of the mosaic's history this is, and how many there are: every shuffle or reroll makes a new board, so nothing is lost */
  board: number;
  boards: number;
  onStep: (delta: number) => void;
  onOpen: (index: number) => void;
  onSave: (index: number) => void;
  onReroll: (index: number) => void;
  onShuffle: () => void;
  /** back to the editor; the mosaic is kept */
  onBack: () => void;
  /** throws the mosaic away */
  onDiscard: () => void;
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
  onGrid,
  looks,
  isSaved,
  board,
  boards,
  onStep,
  onOpen,
  onSave,
  onReroll,
  onShuffle,
  onBack,
  onDiscard,
  fullscreen,
  message,
  children,
  className,
}: MosaicProps) {
  const sizes = [1, 2, 3, 4];

  return (
    <section
      className={cn(styles.root, className)}
      aria-label="Mosaic"
      data-fullscreen={fullscreen || undefined}
    >
      <header className={styles.bar}>
        <strong className={styles.title}>Mosaic</strong>
        <label className={styles.size}>
          <span>Across</span>
          <select
            className={styles.select}
            value={grid.cols}
            onChange={(e) => onGrid({ ...grid, cols: Number(e.target.value) })}
          >
            {sizes
              .filter((n) => !(n === 1 && grid.rows === 1))
              .map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
          </select>
        </label>
        <label className={styles.size}>
          <span>Down</span>
          <select
            className={styles.select}
            value={grid.rows}
            onChange={(e) => onGrid({ ...grid, rows: Number(e.target.value) })}
          >
            {sizes
              .filter((n) => !(n === 1 && grid.cols === 1))
              .map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
          </select>
        </label>
        <Button variant="outline" onClick={onShuffle} title="N">
          <Dices /> Shuffle all
        </Button>
        <div className={styles.steps}>
          <Button
            variant="outline"
            size="icon"
            aria-label="Previous board"
            title="Previous board (←)"
            disabled={board === 0}
            onClick={() => onStep(-1)}
          >
            <ChevronLeft />
          </Button>
          <Muted>
            Board {board + 1} of {boards}
          </Muted>
          <Button
            variant="outline"
            size="icon"
            aria-label="Next board"
            title="Next board (→)"
            disabled={board === boards - 1}
            onClick={() => onStep(1)}
          >
            <ChevronRight />
          </Button>
        </div>
        <div className={styles.leave}>
          <Button variant="outline" onClick={onBack} title="Esc">
            <ArrowLeft /> Editor
          </Button>
          <Button
            variant="outline"
            size="icon"
            aria-label="Discard mosaic"
            title="Discard mosaic"
            onClick={onDiscard}
          >
            <Trash2 />
          </Button>
        </div>
        <Muted className={styles.help}>
          Click a picture to open it in the editor; the mosaic is kept, and M comes back to it.
          Shuffling never loses a board: step back with the arrows. S saves the whole mosaic as one
          image.
        </Muted>
      </header>

      <div
        className={styles.board}
        // the one pair of values CSS can't know: how many tiles across and down
        style={{ "--cols": grid.cols, "--rows": grid.rows } as React.CSSProperties}
      >
        {looks.map((look, i) => (
          <Tile
            // biome-ignore lint/suspicious/noArrayIndexKey: a tile is its place on the board
            key={i}
            look={look}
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
  grid: MosaicGrid;
  saved: boolean;
  onOpen: () => void;
  onSave: () => void;
  onReroll: () => void;
}

/** One picture of the board: drawn small, again whenever its look changes. */
function Tile({ look, grid, saved, onOpen, onSave, onReroll }: TileProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  // a tile has the shape the same part of a saved picture would have
  const full = QUALITIES["4K"] as NonNullable<(typeof QUALITIES)["4K"]>;
  const aspect = full.width / grid.cols / (full.height / grid.rows);
  const width = Math.max(16, Math.round(aspect >= 1 ? PREVIEW_SIDE : PREVIEW_SIDE * aspect));
  const height = Math.max(16, Math.round(aspect >= 1 ? PREVIEW_SIDE / aspect : PREVIEW_SIDE));
  const key = JSON.stringify(withoutText(look));

  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` is the look's content; `look` itself changes identity without changing the picture
  useEffect(() => {
    let current = true;
    enqueue(async () => {
      if (!current) return;
      const drawn = await renderLookCanvas(withoutText(look), {
        width,
        height,
        gpuHops: PREVIEW_HOPS,
        cpuHops: PREVIEW_CPU_HOPS,
      });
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
  }, [key, width, height]);

  return (
    <div className={styles.tile}>
      <button
        type="button"
        className={styles.pick}
        aria-label="Open in the editor"
        title="Open in the editor"
        onClick={onOpen}
      >
        <canvas ref={canvas} className={styles.canvas} width={width} height={height} />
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
