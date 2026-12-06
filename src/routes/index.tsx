import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
  ChevronLeft,
  ChevronRight,
  Dices,
  Keyboard,
  LayoutGrid,
  Maximize,
  Pause,
  Play,
  Save,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/brand";
import { Confirm } from "@/components/confirm";
import { HotkeysDialog } from "@/components/hotkeys";
import { InfoButton } from "@/components/info-button";
import { Inspector } from "@/components/inspector";
import { Library } from "@/components/library";
import { Mosaic } from "@/components/mosaic";
import { MosaicToolbar } from "@/components/mosaic-toolbar";
import { SaveDialog } from "@/components/save-dialog";
import type { Backend } from "@/components/sim-canvas";
import { Slider } from "@/components/slider";
import { Stage, type StageHandle } from "@/components/stage";
import { Muted, Small } from "@/components/typography";
import { GlassButton } from "@/components/ui/glasscn/glass-button";
import { addArt, downloadBlob, LIBRARY_KEY, libraryAvailable } from "@/lib/library";
import {
  joinLook,
  type Locks,
  type Look,
  newLook,
  noLocks,
  rollLook,
  SECTIONS,
  type Section,
} from "@/lib/look";
import { embedLook } from "@/lib/png-meta";
import {
  availableQualities,
  type MosaicGrid,
  QUALITIES,
  renderLookPng,
  renderMosaicPng,
} from "@/lib/sim/export";
import { nudgeParams } from "@/lib/sim/families";
import { whyNoGpu } from "@/lib/sim/gpu";
import styles from "./index.module.css";

export const Route = createFileRoute("/")({ component: Workspace });

const FULLSCREEN_HINT =
  "Space play · N new · R nudge · G C B T reroll · ← → looks · S save · D download · ? all keys · Esc leave";

/** One arrangement of the mosaic: its grid and one look per tile. Every shuffle or reroll adds a new board instead of replacing this one, so nothing is lost without asking. */
interface Board {
  grid: MosaicGrid;
  looks: Look[];
}

/** Which look is which, to tell whether it has been saved. */
const lookKey = (look: Look) => JSON.stringify(look);

/** The whole app: make a picture from a simulation, put a backdrop under it, and keep the ones you like. */
function Workspace() {
  const client = useQueryClient();
  const stage = useRef<StageHandle>(null);

  const [history, setHistory] = useState<Look[]>(() => [newLook()]);
  const [at, setAt] = useState(0);
  const look = history[at] as Look;

  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0.4);
  const [trails, setTrails] = useState(0.88);
  const [backend, setBackend] = useState<Backend>();
  const [locks, setLocks] = useState<Locks>(noLocks);
  const [showKeys, setShowKeys] = useState(false);
  // the mosaic: its boards (oldest first), the one on show, and whether it's in view or kept out of the way while you edit
  const [boards, setBoards] = useState<Board[]>([]);
  const [boardAt, setBoardAt] = useState(0);
  const [view, setView] = useState<"editor" | "mosaic">("editor");
  const [mosaicFull, setMosaicFull] = useState(false);
  const [savedTiles, setSavedTiles] = useState<Set<string>>(new Set());
  // one picture: the tiles share the editor's colors and backdrop, which run across the whole mosaic
  const [joined, setJoined] = useState(false);
  const rawBoard = boards[boardAt];
  const board =
    rawBoard && joined
      ? { ...rawBoard, looks: rawBoard.looks.map((l) => joinLook(l, look)) }
      : rawBoard;
  const mosaic = view === "mosaic" ? board : undefined;
  const [quality, setQuality] = useState("4K");
  const [qualities, setQualities] = useState<string[]>(["4K"]);
  const [message, setMessage] = useState<string>();
  const busy = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  // a single mosaic picture the Save window is about, instead of the whole mosaic
  const [saveTileAt, setSaveTileAt] = useState<number>();
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [progress, setProgress] = useState<number>();
  const messageTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    availableQualities().then((names) => {
      setQualities(names);
      setQuality((q) => (names.includes(q) ? q : (names[names.length - 1] as string)));
    });
  }, []);

  /** shows a line over the picture and under it; a final one clears itself */
  const say = (text: string, final = false) => {
    clearTimeout(messageTimer.current);
    setMessage(text);
    if (final) messageTimer.current = setTimeout(() => setMessage(undefined), 3500);
  };

  const change = (edit: (look: Look) => Look) =>
    setHistory((h) => h.map((l, i) => (i === at ? edit(l) : l)));
  // a new look goes after this one, so Back always returns to what you had
  const push = (next: Look) => {
    setHistory((h) => [...h.slice(0, at + 1), next]);
    setAt(at + 1);
  };
  /** a new board goes after this one, so stepping back always returns to what you had */
  const pushBoard = (next: Board) => {
    setBoards((b) => [...b.slice(0, boardAt + 1), next]);
    setBoardAt(boardAt + 1);
  };
  const roll = (only?: Section) => {
    if (only && locks[only]) return say(`${only} is locked`, true);
    // over a mosaic, every picture is rerolled (onto a new board)
    if (mosaic) {
      return pushBoard({
        ...mosaic,
        looks: (rawBoard?.looks ?? mosaic.looks).map((l) => rollLook(l, { locks, only })),
      });
    }
    push(rollLook(look, { locks, only }));
  };

  // a little wobble of the numbers; while playing, from where the drift has got to
  const nudge = () => {
    if (mosaic) return;
    const recipe = playing && stage.current ? stage.current.snapshot() : look.recipe;
    change((l) => ({
      ...l,
      recipe: { ...recipe, params: nudgeParams(recipe.family, recipe.params) },
    }));
  };

  /** the pictures of a board: this look first, the rest rerolled from it (what's locked stays) */
  const tiles = (count: number, first?: Look) =>
    Array.from({ length: count }, (_, i) => (i === 0 && first ? first : rollLook(look, { locks })));
  /** Shows the mosaic, making the first board from what you're looking at if there isn't one yet; or goes back to the editor, keeping the mosaic. */
  const toggleMosaic = () => {
    if (view === "mosaic") {
      setMosaicFull(false);
      return setView("editor");
    }
    if (!board) {
      // pausing keeps the numbers where they've drifted to, so the first tile is what you were looking at
      const here: Look = { ...look, recipe: stage.current?.snapshot() ?? look.recipe };
      if (playing) togglePlay();
      const grid = { cols: 3, rows: 3 };
      setBoards([{ grid, looks: tiles(9, here) }]);
      setBoardAt(0);
    }
    setView("mosaic");
  };
  const resizeMosaic = (grid: MosaicGrid) => {
    if (!board) return;
    const count = grid.cols * grid.rows;
    pushBoard({ grid, looks: [...(rawBoard?.looks ?? []), ...tiles(count)].slice(0, count) });
  };
  const rerollTile = (index: number) => {
    if (!board) return;
    pushBoard({
      ...board,
      looks: (rawBoard?.looks ?? board.looks).map((l, k) =>
        k === index ? rollLook(l, { locks }) : l,
      ),
    });
  };
  /** Opens a tile in the editor. The mosaic stays as it is, and M returns to it. */
  const openTile = (index: number) => {
    const picked = board?.looks[index];
    if (!picked) return;
    push(picked);
    setMosaicFull(false);
    setView("editor");
    say("Opened in the editor. Your mosaic is kept: press M to go back to it.", true);
  };
  // F fills the page with whichever is on show: the picture, or the mosaic
  const toggleFullscreen = () =>
    view === "mosaic" ? setMosaicFull((v) => !v) : stage.current?.toggleFullscreen();
  const unsavedTiles = board ? board.looks.filter((l) => !savedTiles.has(lookKey(l))).length : 0;
  const discardMosaic = () => setConfirmDiscard(true);
  const doDiscard = () => {
    setBoards([]);
    setBoardAt(0);
    setSavedTiles(new Set());
    setMosaicFull(false);
    setView("editor");
  };
  // a mosaic that is still around is work that would be lost by closing the page
  useEffect(() => {
    if (boards.length === 0) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [boards.length]);
  const step = (delta: number) => {
    if (view === "mosaic")
      return setBoardAt((i) => Math.min(boards.length - 1, Math.max(0, i + delta)));
    setAt((i) => Math.min(history.length - 1, Math.max(0, i + delta)));
  };
  const toggleLock = (section: Section) => setLocks((l) => ({ ...l, [section]: !l[section] }));

  // Playing lets the four numbers wander. Pausing keeps them where they stopped, so what you see is a look you can save.
  const togglePlay = () => {
    if (backend !== "gpu")
      return say("Playing needs WebGPU, which this browser doesn't have", true);
    if (playing && stage.current) {
      const { params } = stage.current.snapshot();
      change((l) => ({ ...l, recipe: { ...l.recipe, params } }));
    }
    setPlaying(!playing);
  };

  /** Gives a finished picture to the library or the browser's downloads. The look is written into the PNG, so the file can be imported back and opened again. */
  const deliver = async (png: Blob, name: string, to: "library" | "download", look?: Look) => {
    const file = look ? embedLook(png, look) : png;
    // some hosts run the page where it can't keep anything: then a save is a download
    if (to === "library" && !(await libraryAvailable())) {
      downloadBlob(file, name);
      say(`This page can't keep a library, so ${name} was downloaded instead`, true);
      return;
    }
    if (to === "download") {
      downloadBlob(file, name);
      say(`Downloaded ${name}`, true);
      return;
    }
    say("Adding to the library…");
    const { added } = await addArt(file, name, look);
    client.invalidateQueries({ queryKey: LIBRARY_KEY });
    say(added ? "Saved to the library" : "That exact picture is already saved", true);
  };

  /** Runs one save at a time, reporting trouble in the same place as everything else. */
  const exclusive = async (work: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await work();
    } catch (error) {
      say(`Couldn't save: ${(error as Error).message}`, true);
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  /** Draws what's on screen at full size (the look, or the whole mosaic), then adds it to the library or downloads it. Nothing on screen changes. */
  const save = (to: "library" | "download") =>
    exclusive(async () => {
      const size = QUALITIES[quality] ?? (QUALITIES["4K"] as NonNullable<(typeof QUALITIES)["4K"]>);
      const progress = (done: number) => {
        setProgress(done);
        say(`Drawing ${quality}: ${Math.round(done * 100)}%`);
      };
      say(`Drawing ${quality}…`);
      if (mosaic) {
        const { cols, rows } = mosaic.grid;
        const png = await renderMosaicPng(
          mosaic.looks,
          mosaic.grid,
          size,
          progress,
          joined ? look : undefined,
        );
        return deliver(png, `mosaic-${cols}x${rows}-${quality}.png`, to);
      }
      // while playing, this is the moment as it is now: the numbers have drifted from the ones in `look`
      const captured: Look = { ...look, recipe: stage.current?.snapshot() ?? look.recipe };
      const png = await renderLookPng(captured, size, progress);
      return deliver(png, `phosphene-${captured.recipe.seed}-${quality}.png`, to, captured);
    });

  /** Saves one tile of the mosaic at the size chosen for saving. The mosaic stays as it is; a tile kept in the library gets a tick. */
  const saveTile = (index: number, to: "library" | "download") =>
    exclusive(async () => {
      const tile = board?.looks[index];
      if (!tile) return;
      const size = QUALITIES[quality] ?? (QUALITIES["4K"] as NonNullable<(typeof QUALITIES)["4K"]>);
      const progress = (done: number) => {
        setProgress(done);
        say(`Drawing ${quality}: ${Math.round(done * 100)}%`);
      };
      say(`Drawing ${quality}…`);
      const png = await renderLookPng(tile, size, progress);
      await deliver(png, `phosphene-${tile.recipe.seed}-${quality}.png`, to, tile);
      if (to === "library") setSavedTiles((saved) => new Set(saved).add(lookKey(tile)));
    });

  /** What the Save window's buttons do: save the one picture it was opened for, or whatever is on screen. */
  const saveFromDialog = (to: "library" | "download") =>
    saveTileAt === undefined ? save(to) : saveTile(saveTileAt, to);

  // keyboard: the handlers change every render, so the listener (added once) reads the latest through a ref
  const keys = useRef<Record<string, () => void>>({});
  keys.current = {
    " ": togglePlay,
    n: () => roll(),
    g: () => roll("shape"),
    c: () => roll("colors"),
    b: () => roll("backdrop"),
    f: toggleFullscreen,
    s: () => save("library"),
    d: () => save("download"),
    r: nudge,
    m: toggleMosaic,
    escape: () => {
      if (showKeys) setShowKeys(false);
      else if (mosaicFull) setMosaicFull(false);
      else if (stage.current?.isFullscreen()) stage.current.exitFullscreen();
      else if (view === "mosaic") setView("editor");
    },
    "?": () => setShowKeys((v) => !v),
    arrowleft: () => step(-1),
    arrowright: () => step(1),
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // a dialog (saving) has the keyboard to itself
      if (document.querySelector('[role="alertdialog"], [role="listbox"]')) return;
      const tag = (event.target as HTMLElement).tagName;
      // a focused button keeps Space and Enter for itself; every other key still works
      const keepsKey = tag === "BUTTON" && (event.key === " " || event.key === "Enter");
      if (
        ["INPUT", "SELECT", "TEXTAREA"].includes(tag) ||
        keepsKey ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey
      )
        return;
      // Shift + 1 to 3 locks a part (the key itself is a symbol, so go by the physical key)
      const digit = /^Digit([1-3])$/.exec(event.code);
      if (event.shiftKey && digit) {
        event.preventDefault();
        toggleLockRef.current(SECTIONS[Number(digit[1]) - 1] as Section);
        return;
      }
      const action = keys.current[event.key.toLowerCase()];
      if (action) {
        event.preventDefault();
        action();
      }
    };
    // after a click, a button lets go of the keyboard, so Space plays instead of pressing it again
    const onClick = (event: MouseEvent) => {
      if (event.detail > 0) (event.target as HTMLElement).closest("button")?.blur();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick);
    };
  }, []);
  const toggleLockRef = useRef(toggleLock);
  toggleLockRef.current = toggleLock;

  return (
    <div className={styles.app}>
      <header className={styles.header}>
        <div className={styles.bar}>
          <Brand />
          <div className={styles.toolbar} role="toolbar" aria-label="Main tools">
            <GlassButton onClick={togglePlay} disabled={backend !== "gpu"} title="Space">
              {playing ? <Pause /> : <Play />} {playing ? "Pause" : "Play"}
            </GlassButton>
            <GlassButton variant="outline" onClick={() => roll()} title="N">
              <Dices /> New
            </GlassButton>
            <GlassButton
              variant="outline"
              size="icon"
              aria-label="Previous look"
              disabled={at === 0}
              onClick={() => step(-1)}
            >
              <ChevronLeft />
            </GlassButton>
            <GlassButton
              variant="outline"
              size="icon"
              aria-label="Next look"
              disabled={at === history.length - 1}
              onClick={() => step(1)}
            >
              <ChevronRight />
            </GlassButton>
            <GlassButton
              variant="outline"
              data-active={view === "mosaic" || undefined}
              onClick={toggleMosaic}
              title="M"
            >
              <LayoutGrid /> {board && view === "editor" ? "Back to mosaic" : "Mosaic"}
            </GlassButton>
            <GlassButton variant="outline" onClick={toggleFullscreen} title="F">
              <Maximize /> Fullscreen
            </GlassButton>
            <GlassButton
              variant="outline"
              onClick={() => setSaveOpen(true)}
              title="Save or download"
            >
              <Save /> Save
            </GlassButton>
          </div>
          <div className={styles.corner}>
            {message && (
              <Small className={styles.message} role="status">
                {message}
              </Small>
            )}
            <GlassButton
              variant="outline"
              size="icon"
              aria-label="Keyboard shortcuts"
              onClick={() => setShowKeys((v) => !v)}
              title="?"
            >
              <Keyboard />
            </GlassButton>
            <InfoButton label="About">
              <Small>
                {look.recipe.family} · seed {look.recipe.seed} · look {at + 1} of {history.length}
              </Small>
              {mosaic && (
                <Small>
                  Mosaic {mosaic.grid.cols}×{mosaic.grid.rows} · board {boardAt + 1} of{" "}
                  {boards.length}
                </Small>
              )}
              {backend && (
                <Small>
                  Drawn on{" "}
                  {backend === "gpu"
                    ? "the graphics card"
                    : `the processor (no WebGPU: ${whyNoGpu() ?? "unknown"})`}
                  {playing && " · playing"}
                </Small>
              )}
              <p className={styles.credit}>
                Phosphene turns chaotic simulations into pictures made of light. Made by{" "}
                <a className="link" href="https://jaygriff.com" target="_blank" rel="noreferrer">
                  Jay Griffin
                </a>
                .
              </p>
            </InfoButton>
          </div>
        </div>
        {mosaic && (
          <MosaicToolbar
            grid={mosaic.grid}
            onGrid={resizeMosaic}
            joined={joined}
            onJoin={setJoined}
            onShuffle={() => roll()}
            board={boardAt}
            boards={boards.length}
            onStep={step}
            onBack={() => {
              setMosaicFull(false);
              setView("editor");
            }}
            onDiscard={discardMosaic}
          />
        )}
      </header>

      <div className={styles.body}>
        <Library
          className={styles.library}
          onOpen={(saved) => {
            push(saved);
            setPlaying(false);
          }}
        />

        <main className={styles.stageArea}>
          {mosaic && (
            <Mosaic
              grid={mosaic.grid}
              looks={mosaic.looks}
              joined={joined ? look : undefined}
              isSaved={(l) => savedTiles.has(lookKey(l))}
              onOpen={openTile}
              onSave={setSaveTileAt}
              onReroll={rerollTile}
              fullscreen={mosaicFull}
              message={message}
            />
          )}
          <div className={styles.stageColumn} hidden={!!mosaic}>
            <Stage
              ref={stage}
              look={look}
              playing={playing}
              speed={speed}
              trails={trails}
              message={message}
              hint={FULLSCREEN_HINT}
              onBackend={setBackend}
            ></Stage>
          </div>
        </main>

        <div className={styles.sidebar}>
          {backend === "gpu" && (
            <section className={styles.playback} aria-label="Playback">
              <Slider
                label="Drift"
                min={0.1}
                max={4}
                step={0.05}
                value={speed}
                onChange={setSpeed}
              />
              <Slider
                label="Trails"
                min={0}
                max={0.97}
                step={0.01}
                value={trails}
                onChange={setTrails}
              />
            </section>
          )}
          {backend === "cpu" && (
            <Muted className={styles.playback}>
              This browser has no WebGPU, so pictures are drawn on the processor: stills only, no
              Play.
            </Muted>
          )}
          <Inspector
            className={styles.inspector}
            look={look}
            onChange={change}
            locks={locks}
            onToggleLock={toggleLock}
            onRoll={roll}
            onNudge={nudge}
            playing={playing}
          />
        </div>
      </div>
      <HotkeysDialog open={showKeys} onOpenChange={setShowKeys} />
      <SaveDialog
        open={saveOpen || saveTileAt !== undefined}
        onClose={() => {
          setSaveOpen(false);
          setSaveTileAt(undefined);
        }}
        what={
          saveTileAt !== undefined
            ? `picture ${saveTileAt + 1} of the mosaic`
            : mosaic
              ? `the whole mosaic (${mosaic.grid.cols}×${mosaic.grid.rows})`
              : "this picture"
        }
        qualities={qualities}
        quality={quality}
        onQuality={setQuality}
        onSave={saveFromDialog}
        saving={saving}
        progress={progress}
        message={message}
      />
      <Confirm
        open={confirmDiscard}
        onOpenChange={setConfirmDiscard}
        title="Discard the mosaic?"
        description={`${boards.length} board${boards.length === 1 ? "" : "s"} will be thrown away, and ${unsavedTiles} picture${unsavedTiles === 1 ? "" : "s"} on this one ${unsavedTiles === 1 ? "isn't" : "aren't"} saved. Open or save the ones you want first.`}
        confirmLabel="Discard"
        onConfirm={doDiscard}
      />
    </div>
  );
}
