import { Fragment } from "react";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import styles from "./hotkeys.module.css";
import { Modal } from "./modal";

/** Every shortcut: its keys (a "+" joins keys pressed together; keys alone are alternatives) and what it does. */
export const HOTKEYS: { keys: string[]; join?: "+"; what: string }[] = [
  { keys: ["Space"], what: "Play or pause the simulation" },
  {
    keys: ["N"],
    what: "New look (everything that isn't locked); in a mosaic, shuffle every picture",
  },
  { keys: ["G", "C", "B"], what: "Reroll just the shape, colors or backdrop" },
  { keys: ["R"], what: "Nudge: wobble the numbers a little, staying close to this picture" },
  { keys: ["←", "→"], what: "Step back and forward through your looks (or through mosaic boards)" },
  {
    keys: ["Shift", "1–3"],
    join: "+",
    what: "Lock or unlock that part, so rerolls leave it alone",
  },
  { keys: ["F"], what: "Fullscreen: just the picture, filling the page" },
  {
    keys: ["S"],
    what: "Save to the library, or the whole mosaic as one image (stays where you are)",
  },
  { keys: ["D"], what: "Download as a PNG" },
  { keys: ["M"], what: "Mosaic: show it, or go back to the editor (the mosaic is kept)" },
  {
    keys: ["Esc"],
    what: "Close a window, leave fullscreen, or go back to the editor from a mosaic",
  },
  { keys: ["?"], what: "Show the shortcuts" },
];

/** The keyboard shortcuts, in a modal. */
export function HotkeysDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Keyboard shortcuts" wide>
      <dl className={styles.list}>
        {HOTKEYS.map(({ keys, join, what }) => (
          <div key={what} className={styles.row}>
            <dt>
              <KbdGroup>
                {keys.map((key, i) => (
                  <Fragment key={key}>
                    {i > 0 && join && <span className={styles.plus}>{join}</span>}
                    <Kbd className={styles.key}>{key}</Kbd>
                  </Fragment>
                ))}
              </KbdGroup>
            </dt>
            <dd className={styles.what}>{what}</dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
