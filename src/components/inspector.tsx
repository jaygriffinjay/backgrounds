import { Lock, LockOpen, Shuffle, Waves } from "lucide-react";
import { GlassButton } from "@/components/ui/glasscn/glass-button";
import { randomBackground } from "@/lib/color";
import { type Locks, type Look, SECTIONS, type Section } from "@/lib/look";
import { FAMILY_INFO, paramSpecs } from "@/lib/sim/families";
import { randomPalette } from "@/lib/sim/palette";
import { COLOR_MODES, FAMILIES, type Recipe } from "@/lib/sim/recipe";
import { createRng } from "@/lib/sim/rng";
import { cn } from "@/lib/utils";
import { Dropdown } from "./dropdown";
import styles from "./inspector.module.css";
import { Slider } from "./slider";
import { Muted } from "./typography";

const TITLES: Record<Section, string> = {
  shape: "Shape",
  colors: "Colors",
  backdrop: "Backdrop",
};

interface InspectorProps {
  look: Look;
  /** changes the look being worked on */
  onChange: (change: (look: Look) => Look) => void;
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

const ROLL_KEYS: Record<Section, string> = { shape: "G", colors: "C", backdrop: "B" };

const FAMILY_GROUPS = ["Maps", "Flows", "Field"] as const;

const newSeed = () => Math.floor(Math.random() * 2 ** 32);

/** The controls for the look being worked on: three parts, all in view. Each part can be rerolled alone, or locked so rerolling leaves it alone. */
export function Inspector({
  look,
  onChange,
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
      {SECTIONS.map((section, i) => (
        <section key={section} className={styles.part} aria-labelledby={`part-${section}`}>
          <header className={styles.head}>
            <h2 id={`part-${section}`} className={styles.title}>
              {TITLES[section]}
            </h2>
            <div className={styles.actions}>
              {section === "shape" && (
                <GlassButton variant="outline" onClick={onNudge} title="Nudge (R)">
                  <Waves /> Nudge
                </GlassButton>
              )}
              <GlassButton
                variant="outline"
                onClick={() => onRoll(section)}
                disabled={locks[section]}
                title={`Reroll ${TITLES[section].toLowerCase()} (${ROLL_KEYS[section]})`}
              >
                <Shuffle /> Reroll
              </GlassButton>
              <GlassButton
                variant="outline"
                data-active={locks[section] || undefined}
                size="icon"
                aria-pressed={locks[section]}
                aria-label={`Lock ${TITLES[section].toLowerCase()} (Shift+${i + 1})`}
                title={`${locks[section] ? "Unlock" : "Lock"} ${TITLES[section].toLowerCase()} (Shift+${i + 1})`}
                onClick={() => onToggleLock(section)}
              >
                {locks[section] ? <Lock /> : <LockOpen />}
              </GlassButton>
            </div>
          </header>
          <div className={styles.panel}>
            {section === "shape" && <ShapePanel look={look} recipe={recipe} playing={playing} />}
            {section === "colors" && <ColorsPanel look={look} recipe={recipe} />}
            {section === "backdrop" && <BackdropPanel look={look} onChange={onChange} />}
          </div>
        </section>
      ))}
    </section>
  );
}

interface RecipePanelProps {
  look: Look;
  recipe: (patch: Partial<Recipe>) => void;
}

function ShapePanel({ look, recipe, playing }: RecipePanelProps & { playing: boolean }) {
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
        <Dropdown
          label="Formula"
          value={r.family}
          onChange={(v) => setFamily(v as Recipe["family"])}
          groups={FAMILY_GROUPS.map((group) => ({
            label: group,
            options: FAMILIES.filter((f) => FAMILY_INFO[f].group === group).map((f) => ({
              value: f,
              label: FAMILY_INFO[f].label,
            })),
          }))}
        />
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
      {playing && <Muted>Playing: the numbers are drifting.</Muted>}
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
        <GlassButton
          variant="outline"
          onClick={() => recipe({ palette: randomPalette(createRng(newSeed())) })}
        >
          <Shuffle /> New palette
        </GlassButton>
      </div>
      <label className={styles.field}>
        <span className={styles.label}>Colored by</span>
        <Dropdown
          label="Colored by"
          value={r.colorMode}
          onChange={(v) => recipe({ colorMode: v as Recipe["colorMode"] })}
          options={COLOR_MODES.map((m) => ({ value: m, label: m }))}
        />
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
        <GlassButton variant="outline" onClick={() => patch(randomBackground())}>
          <Shuffle /> Random
        </GlassButton>
        <GlassButton
          variant="outline"
          onClick={() => patch({ from: "#000000", to: "#000000", angle: 180 })}
        >
          Black
        </GlassButton>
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
