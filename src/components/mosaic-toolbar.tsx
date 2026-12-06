import { ArrowLeft, ChevronLeft, ChevronRight, Dices, Trash2 } from "lucide-react";
import { GlassButton } from "@/components/ui/glasscn/glass-button";
import { GlassCheckbox } from "@/components/ui/glasscn/glass-checkbox";
import type { MosaicGrid } from "@/lib/sim/export";
import { Dropdown } from "./dropdown";
import { InfoButton } from "./info-button";
import styles from "./mosaic-toolbar.module.css";
import { Muted } from "./typography";

const SIZES = [1, 2, 3, 4];

interface MosaicToolbarProps {
  grid: MosaicGrid;
  onGrid: (grid: MosaicGrid) => void;
  /** one picture: the tiles share the editor's colors and backdrop */
  joined: boolean;
  onJoin: (on: boolean) => void;
  onShuffle: () => void;
  /** which board of the mosaic's history this is, and how many there are: every shuffle or reroll makes a new board, so nothing is lost */
  board: number;
  boards: number;
  onStep: (delta: number) => void;
  /** back to the editor; the mosaic is kept */
  onBack: () => void;
  /** throws the mosaic away */
  onDiscard: () => void;
}

/** The mosaic's tools, in a second row of the toolbar while a mosaic is showing. */
export function MosaicToolbar({
  grid,
  onGrid,
  joined,
  onJoin,
  onShuffle,
  board,
  boards,
  onStep,
  onBack,
  onDiscard,
}: MosaicToolbarProps) {
  return (
    <div className={styles.root} role="toolbar" aria-label="Mosaic tools">
      <strong className={styles.title}>Mosaic</strong>
      <label className={styles.size}>
        <span>Across</span>
        <Dropdown
          label="Across"
          value={String(grid.cols)}
          onChange={(v) => onGrid({ ...grid, cols: Number(v) })}
          options={SIZES.filter((n) => !(n === 1 && grid.rows === 1)).map((n) => ({
            value: String(n),
            label: String(n),
          }))}
          className={styles.sizePick}
        />
      </label>
      <label className={styles.size}>
        <span>Down</span>
        <Dropdown
          label="Down"
          value={String(grid.rows)}
          onChange={(v) => onGrid({ ...grid, rows: Number(v) })}
          options={SIZES.filter((n) => !(n === 1 && grid.cols === 1)).map((n) => ({
            value: String(n),
            label: String(n),
          }))}
          className={styles.sizePick}
        />
      </label>
      <label
        className={styles.join}
        title="Every tile takes its colors and backdrop from the editor's current look, and the backdrop runs across the whole mosaic"
      >
        <GlassCheckbox checked={joined} onCheckedChange={onJoin} />
        One picture
      </label>
      <GlassButton variant="outline" onClick={onShuffle} title="N">
        <Dices /> Shuffle all
      </GlassButton>
      <div className={styles.steps}>
        <GlassButton
          variant="outline"
          size="icon"
          aria-label="Previous board"
          title="Previous board (←)"
          disabled={board === 0}
          onClick={() => onStep(-1)}
        >
          <ChevronLeft />
        </GlassButton>
        <Muted>
          Board {board + 1} of {boards}
        </Muted>
        <GlassButton
          variant="outline"
          size="icon"
          aria-label="Next board"
          title="Next board (→)"
          disabled={board === boards - 1}
          onClick={() => onStep(1)}
        >
          <ChevronRight />
        </GlassButton>
      </div>
      <GlassButton variant="outline" onClick={onBack} title="Esc">
        <ArrowLeft /> Editor
      </GlassButton>
      <GlassButton
        variant="outline"
        size="icon"
        aria-label="Discard mosaic"
        title="Discard mosaic"
        onClick={onDiscard}
      >
        <Trash2 />
      </GlassButton>
      <InfoButton label="How the mosaic works">
        <p>Click a picture to open it in the editor. The mosaic is kept, and M comes back to it.</p>
        <p>Shuffling never loses a board: step back and forward with the arrows.</p>
        <p>S saves the whole mosaic as one image. The buttons on a picture save just that one.</p>
        <p>
          One picture takes its colors and backdrop from the editor's current look and spreads them
          across the whole mosaic. Change them in the editor, then press M to come back.
        </p>
      </InfoButton>
    </div>
  );
}
