import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Lock, LockOpen, Shuffle, Waves } from "lucide-react";
import { useId, useState } from "react";
import { randomBackground } from "@/lib/color";
import { type CatalogFont, fetchCatalog, pickWeight } from "@/lib/google-fonts";
import { type Locks, type Look, SECTIONS, type Section } from "@/lib/look";
import { FAMILY_INFO, paramSpecs } from "@/lib/sim/families";
import { randomPalette } from "@/lib/sim/palette";
import { COLOR_MODES, FAMILIES, type Recipe } from "@/lib/sim/recipe";
import { createRng } from "@/lib/sim/rng";
import { cn } from "@/lib/utils";
import styles from "./inspector.module.css";
import { Slider } from "./slider";
import { Muted } from "./typography";
import { Button } from "./ui/button";

const TITLES: Record<Section, string> = {
  shape: "Shape",
  colors: "Colors",
  backdrop: "Backdrop",
  text: "Text",
};

interface InspectorProps {
  look: Look;
  /** changes the look being worked on */
  onChange: (change: (look: Look) => Look) => void;
  tab: Section;
  onTab: (tab: Section) => void;
  locks: Locks;
  onToggleLock: (section: Section) => void;
  /** rerolls one part (the page decides what that means, so the hotkeys do exactly the same) */
  onRoll: (section: Section) => void;
  /** wobbles the numbers a little */
  onNudge: () => void;
  /** while playing, the four numbers belong to the simulation */
  playing: boolean;
  className?: string;
}

const FAMILY_GROUPS = ["Maps", "Flows", "Field"] as const;

const newSeed = () => Math.floor(Math.random() * 2 ** 32);

/** The controls for the look being worked on, in four tabs. Each part can be locked so rerolling leaves it alone. */
export function Inspector({
  look,
  onChange,
  tab,
  onTab,
  locks,
  onToggleLock,
  onRoll,
  onNudge,
  playing,
  className,
}: InspectorProps) {
  const recipe = (patch: Partial<Recipe>) =>
    onChange((l) => ({ ...l, recipe: { ...l.recipe, ...patch } }));

  return (
    <section className={cn(styles.root, className)} aria-label="Settings">
      <div className={styles.tabs} role="tablist">
        {SECTIONS.map((section, i) => (
          <div key={section} className={styles.tab} data-active={tab === section || undefined}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === section}
              className={styles.tabButton}
              onClick={() => onTab(section)}
              title={`${TITLES[section]} (${i + 1})`}
            >
              {TITLES[section]}
            </button>
            <button
              type="button"
              className={styles.lock}
              data-locked={locks[section] || undefined}
              aria-pressed={locks[section]}
              aria-label={`Lock ${TITLES[section].toLowerCase()} (Shift+${i + 1})`}
              title={`${locks[section] ? "Unlock" : "Lock"} ${TITLES[section].toLowerCase()} (Shift+${i + 1})`}
              onClick={() => onToggleLock(section)}
            >
              {locks[section] ? <Lock /> : <LockOpen />}
            </button>
          </div>
        ))}
      </div>

      <div className={styles.panel} role="tabpanel">
        <Button variant="outline" onClick={() => onRoll(tab)} disabled={locks[tab]}>
          <Shuffle /> Reroll {TITLES[tab].toLowerCase()}
        </Button>

        {tab === "shape" && (
          <ShapePanel look={look} recipe={recipe} playing={playing} onNudge={onNudge} />
        )}
        {tab === "colors" && <ColorsPanel look={look} recipe={recipe} />}
        {tab === "backdrop" && <BackdropPanel look={look} onChange={onChange} />}
        {tab === "text" && <TextPanel look={look} onChange={onChange} />}
      </div>
    </section>
  );
}

interface RecipePanelProps {
  look: Look;
  recipe: (patch: Partial<Recipe>) => void;
}

function ShapePanel({
  look,
  recipe,
  playing,
  onNudge,
}: RecipePanelProps & { playing: boolean; onNudge: () => void }) {
  const r = look.recipe;
  const info = FAMILY_INFO[r.family];
  const setParam = (index: number, value: number) =>
    recipe({ params: r.params.map((p, i) => (i === index ? value : p)) as Recipe["params"] });
  // a different formula means different numbers, so start from the ones that suit it
  const setFamily = (family: Recipe["family"]) => {
    const next = FAMILY_INFO[family];
    recipe({
      family,
      params: [...next.home],
      yaw: next.dim3 ? 20 : 0,
      pitch: next.dim3 ? 15 : 0,
    });
  };

  return (
    <>
      <label className={styles.field}>
        <span className={styles.label}>Formula</span>
        <select
          className={styles.input}
          value={r.family}
          onChange={(e) => setFamily(e.target.value as Recipe["family"])}
        >
          {FAMILY_GROUPS.map((group) => (
            <optgroup key={group} label={group}>
              {FAMILIES.filter((f) => FAMILY_INFO[f].group === group).map((f) => (
                <option key={f} value={f}>
                  {FAMILY_INFO[f].label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      {paramSpecs(r.family).map(({ index, spec }) => (
        <Slider
          key={`${r.family}-${spec.name}`}
          label={spec.name}
          min={spec.min}
          max={spec.max}
          step={(spec.max - spec.min) / 5000}
          value={r.params[index] as number}
          onChange={(v) => setParam(index, v)}
          disabled={playing}
        />
      ))}
      <div className={styles.row}>
        <Button variant="outline" onClick={onNudge} title="R">
          <Waves /> Nudge
        </Button>
        {playing && <Muted>Playing: the numbers are drifting.</Muted>}
      </div>
      {info.dim3 && (
        <>
          <Slider
            label="Yaw"
            min={0}
            max={360}
            step={1}
            value={r.yaw}
            onChange={(yaw) => recipe({ yaw })}
          />
          <Slider
            label="Pitch"
            min={-90}
            max={90}
            step={1}
            value={r.pitch}
            onChange={(pitch) => recipe({ pitch })}
          />
        </>
      )}
      <Slider
        label="Mirrors"
        min={1}
        max={12}
        step={1}
        value={r.symmetry}
        onChange={(symmetry) => recipe({ symmetry })}
      />
      <Slider
        label="Zoom"
        min={0.3}
        max={4}
        step={0.01}
        value={r.zoom}
        onChange={(zoom) => recipe({ zoom })}
      />
      <Slider
        label="Turn"
        min={0}
        max={360}
        step={1}
        value={r.rotation}
        onChange={(rotation) => recipe({ rotation })}
      />
    </>
  );
}

function ColorsPanel({ look, recipe }: RecipePanelProps) {
  const r = look.recipe;
  return (
    <>
      <div className={styles.row}>
        {r.palette.map((color, i) => (
          <input
            // biome-ignore lint/suspicious/noArrayIndexKey: stops have no identity beyond their position
            key={i}
            className={styles.color}
            type="color"
            aria-label={`Color ${i + 1}`}
            value={color}
            onChange={(e) =>
              recipe({ palette: r.palette.map((c, k) => (k === i ? e.target.value : c)) })
            }
          />
        ))}
        <Button
          variant="outline"
          onClick={() => recipe({ palette: randomPalette(createRng(newSeed())) })}
        >
          <Shuffle /> New palette
        </Button>
      </div>
      <label className={styles.field}>
        <span className={styles.label}>Colored by</span>
        <select
          className={styles.input}
          value={r.colorMode}
          onChange={(e) => recipe({ colorMode: e.target.value as Recipe["colorMode"] })}
        >
          {COLOR_MODES.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </label>
      <Slider
        label="Slide"
        min={0}
        max={1}
        step={0.005}
        value={r.paletteShift}
        onChange={(paletteShift) => recipe({ paletteShift })}
      />
      <Slider
        label="Exposure"
        min={0.05}
        max={20}
        step={0.05}
        value={r.exposure}
        onChange={(exposure) => recipe({ exposure })}
      />
      <Slider
        label="Gamma"
        min={1}
        max={4}
        step={0.05}
        value={r.gamma}
        onChange={(gamma) => recipe({ gamma })}
      />
    </>
  );
}

function BackdropPanel({ look, onChange }: Pick<InspectorProps, "look" | "onChange">) {
  const b = look.backdrop;
  const patch = (change: Partial<Look["backdrop"]>) =>
    onChange((l) => ({ ...l, backdrop: { ...l.backdrop, ...change } }));
  return (
    <>
      <div className={styles.row}>
        <span className={styles.label}>Colors</span>
        <input
          className={styles.color}
          type="color"
          aria-label="Backdrop, first color"
          value={b.from}
          onChange={(e) => patch({ from: e.target.value })}
        />
        <input
          className={styles.color}
          type="color"
          aria-label="Backdrop, second color"
          value={b.to}
          onChange={(e) => patch({ to: e.target.value })}
        />
        <Button variant="outline" onClick={() => patch(randomBackground())}>
          <Shuffle /> Random
        </Button>
        <Button
          variant="outline"
          onClick={() => patch({ from: "#000000", to: "#000000", angle: 180 })}
        >
          Black
        </Button>
      </div>
      <Slider
        label="Angle"
        min={0}
        max={360}
        step={1}
        value={b.angle}
        onChange={(angle) => patch({ angle })}
      />
    </>
  );
}

function TextPanel({ look, onChange }: Pick<InspectorProps, "look" | "onChange">) {
  const t = look.text;
  const listId = useId();
  const patch = (change: Partial<Look["text"]>) =>
    onChange((l) => ({ ...l, text: { ...l.text, ...change } }));

  const catalog = useQuery({
    queryKey: ["font-catalog"],
    queryFn: fetchCatalog,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const fonts = catalog.data ?? [];
  const index = fonts.findIndex((f) => f.family === t.family);
  const font = fonts[index];
  const [query, setQuery] = useState<string>();

  const choose = (next: CatalogFont) => {
    patch({ family: next.family, weight: pickWeight(next.weights, t.weight) });
    setQuery(undefined);
  };
  const step = (delta: number) => {
    const next = fonts[(Math.max(index, 0) + delta + fonts.length) % fonts.length];
    if (next) choose(next);
  };

  return (
    <>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={t.enabled}
          onChange={(e) => patch({ enabled: e.target.checked })}
        />
        <span>Show text</span>
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Words</span>
        <input
          className={styles.input}
          value={t.content}
          onChange={(e) => patch({ content: e.target.value })}
        />
      </label>
      <label className={styles.field}>
        <span className={styles.label}>
          Font {font && `(${font.category}, ${index + 1} of ${fonts.length})`}
        </span>
        <input
          className={styles.input}
          type="search"
          list={listId}
          value={query ?? t.family}
          onChange={(e) => {
            setQuery(e.target.value);
            const match = fonts.find(
              (f) => f.family.toLowerCase() === e.target.value.trim().toLowerCase(),
            );
            if (match) choose(match);
          }}
          onBlur={() => setQuery(undefined)}
          placeholder={catalog.isPending ? "Loading fonts…" : "Search fonts"}
          disabled={catalog.isPending}
          autoComplete="off"
        />
        <datalist id={listId}>
          {fonts.map((f) => (
            <option key={f.family} value={f.family} />
          ))}
        </datalist>
      </label>
      {catalog.isError && (
        <Muted role="status">The font list couldn't load. Reload to retry.</Muted>
      )}
      <div className={styles.row}>
        <Button
          variant="outline"
          size="icon"
          aria-label="Previous font"
          onClick={() => step(-1)}
          disabled={!fonts.length}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="outline"
          size="icon"
          aria-label="Next font"
          onClick={() => step(1)}
          disabled={!fonts.length}
        >
          <ChevronRight />
        </Button>
        <label className={styles.inline}>
          <span className={styles.label}>Weight</span>
          <select
            className={styles.input}
            value={t.weight}
            onChange={(e) => patch({ weight: Number(e.target.value) })}
          >
            {(font?.weights ?? [t.weight]).map((w) => (
              <option key={w} value={w}>
                {w}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.inline}>
          <span className={styles.label}>Color</span>
          <input
            className={styles.color}
            type="color"
            value={t.color}
            onChange={(e) => patch({ color: e.target.value })}
          />
        </label>
      </div>
      <Slider
        label="Size"
        min={0.4}
        max={2.5}
        step={0.01}
        value={t.size}
        onChange={(size) => patch({ size })}
      />
      <Slider
        label="Spacing"
        min={-0.05}
        max={0.2}
        step={0.005}
        value={t.tracking}
        onChange={(tracking) => patch({ tracking })}
      />
      <Slider
        label="Height"
        min={-5}
        max={55}
        step={0.1}
        value={t.y}
        onChange={(y) => patch({ y })}
      />
    </>
  );
}
