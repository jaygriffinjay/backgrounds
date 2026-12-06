import styles from "./slider.module.css";

interface SliderProps {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}

/** A labelled slider: name, track, and the number it's on. */
export function Slider({ label, min, max, step, value, onChange, disabled }: SliderProps) {
  return (
    <label className={styles.slider}>
      <span className={styles.label}>{label}</span>
      <input
        className={styles.range}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <output className={styles.value}>{Math.round(value * 1000) / 1000}</output>
    </label>
  );
}
