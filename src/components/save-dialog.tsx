import { Download, Library } from "lucide-react";
import { GlassButton } from "@/components/ui/glasscn/glass-button";
import { GlassProgress } from "@/components/ui/glasscn/glass-progress";
import { GlassRadioGroupItem } from "@/components/ui/glasscn/glass-radio-group";
import { RadioGroup } from "@/components/ui/radio-group";
import { QUALITIES } from "@/lib/sim/export";
import { Modal } from "./modal";
import styles from "./save-dialog.module.css";
import { Muted, Small } from "./typography";

/** What each size is for, so choosing one is easy. */
const HINTS: Record<string, string> = {
  Draft: "Quick. To keep an idea so it can be opened and improved later.",
  "1080p": "Screens and slides.",
  "4K": "Wallpapers. Takes a little while.",
  "8K": "The biggest. Needs a strong graphics card and a while.",
};

interface SaveDialogProps {
  open: boolean;
  onClose: () => void;
  /** what is about to be saved, in words: "this picture" or "the whole mosaic" */
  what: string;
  /** the sizes this machine can make, and the one chosen */
  qualities: string[];
  quality: string;
  onQuality: (quality: string) => void;
  onSave: (to: "library" | "download") => void;
  /** a save is in progress */
  saving: boolean;
  /** how far along it is, 0 to 1 */
  progress?: number;
  /** how it's going, or how it went */
  message?: string;
}

/** Every way to keep what's on screen: the size, and whether it goes to the library or a download. */
export function SaveDialog({
  open,
  onClose,
  what,
  qualities,
  quality,
  onQuality,
  onSave,
  saving,
  progress,
  message,
}: SaveDialogProps) {
  return (
    <Modal
      open={open}
      onOpenChange={(next) => !next && !saving && onClose()}
      title={`Save ${what}`}
      description="Choose a size, then keep it in the library or download it."
      hideClose={saving}
      className={styles.root}
      footer={
        <>
          <GlassButton variant="outline" disabled={saving} onClick={() => onSave("download")}>
            <Download /> Download PNG
          </GlassButton>
          <GlassButton disabled={saving} onClick={() => onSave("library")}>
            <Library /> Save to library
          </GlassButton>
        </>
      }
    >
      <RadioGroup
        value={quality}
        onValueChange={(next) => onQuality(String(next))}
        disabled={saving}
        aria-label="Size"
      >
        {qualities.map((name) => {
          const size = QUALITIES[name];
          return (
            <label key={name} className={styles.size} data-selected={name === quality || undefined}>
              <GlassRadioGroupItem value={name} className={styles.radio} />
              <span className={styles.name}>{name}</span>
              {size && (
                <Small className={styles.pixels}>
                  {size.width} × {size.height}
                </Small>
              )}
              <Muted className={styles.hint}>{HINTS[name]}</Muted>
            </label>
          );
        })}
      </RadioGroup>
      {saving && <GlassProgress value={Math.round((progress ?? 0) * 100)} />}
      <p className={styles.status} role="status">
        {message}
      </p>
      <Muted className={styles.note}>
        The library lives in this browser only. A downloaded PNG keeps a copy anywhere, and has the
        picture's settings inside it.
      </Muted>
    </Modal>
  );
}
