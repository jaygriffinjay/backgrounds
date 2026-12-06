import { cn } from "@/lib/utils";
import styles from "./hotkeys.module.css";

/** Every hotkey and what it does. The same keys work in the app, in fullscreen and over a mosaic. */
export const HOTKEYS: [string, string][] = [
  ["Space", "Play or pause the simulation"],
  ["N", "New look (everything that isn't locked); in a mosaic, shuffle every picture"],
  ["G / C / B / T", "Reroll just the shape / colors / backdrop / text font"],
  ["R", "Nudge: wobble the numbers a little, staying close to this picture"],
  ["← →", "Step back and forward through your looks (or through mosaic boards)"],
  ["1 2 3 4", "Open the Shape / Colors / Backdrop / Text tab"],
  ["Shift + 1 2 3 4", "Lock or unlock that part, so rerolls leave it alone"],
  ["F", "Fullscreen: just the picture, filling the page"],
  ["S", "Save to the library, or the whole mosaic as one image (stays where you are)"],
  ["D", "Download as a PNG"],
  ["M", "Mosaic: show it, or go back to the editor (the mosaic is kept)"],
  ["Esc", "Close this list, leave fullscreen, or go back to the editor from a mosaic"],
  ["?", "Show or hide this list"],
];

/** The hotkey list laid over whatever it's put inside (the picture, fullscreen or not, or a mosaic). */
export function HotkeyOverlay({ className }: { className?: string }) {
  return (
    <div className={cn(styles.root, className)} role="dialog" aria-label="Keyboard shortcuts">
      <dl className={styles.panel}>
        <dt className={styles.title}>Keyboard shortcuts</dt>
        <dd className={styles.list}>
          {HOTKEYS.map(([key, what]) => (
            <div key={key} className={styles.row}>
              <kbd className={styles.key}>{key}</kbd>
              <span className={styles.what}>{what}</span>
            </div>
          ))}
        </dd>
      </dl>
    </div>
  );
}
