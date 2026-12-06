import { ChevronLeft, ChevronRight, Download, ExternalLink, X } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { GlassButton } from "@/components/ui/glasscn/glass-button";
import { type ArtEntry, downloadBlob, getArtImage } from "@/lib/library";
import styles from "./lightbox.module.css";

interface LightboxProps {
  /** the pictures that can be stepped through, and which one is showing */
  entries: ArtEntry[];
  at: number;
  onAt: (index: number) => void;
  onClose: () => void;
  /** opens the showing picture as a working copy */
  onOpen: (entry: ArtEntry) => void;
}

/** One saved picture over the whole page, at full size. ← → step through the library, Esc closes. */
export function Lightbox({ entries, at, onAt, onClose, onOpen }: LightboxProps) {
  const entry = entries[at];
  const [url, setUrl] = useState<string>();
  const [image, setImage] = useState<Blob>();

  // the small preview at once, then the full-size picture when it has been read
  useEffect(() => {
    if (!entry) return;
    let current = true;
    let made = URL.createObjectURL(entry.preview);
    setUrl(made);
    setImage(undefined);
    getArtImage(entry.id).then((full) => {
      if (!current || !full) return;
      URL.revokeObjectURL(made);
      made = URL.createObjectURL(full);
      setUrl(made);
      setImage(full);
    });
    return () => {
      current = false;
      URL.revokeObjectURL(made);
    };
  }, [entry]);

  const step = (delta: number) => onAt(Math.min(entries.length - 1, Math.max(0, at + delta)));

  // while it's open, the keys are the lightbox's: nothing underneath hears them
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      event.stopImmediatePropagation();
      if (event.key === "Escape") onClose();
      else if (event.key === "ArrowLeft") step(-1);
      else if (event.key === "ArrowRight") step(1);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  });

  if (!entry) return null;
  return createPortal(
    // biome-ignore lint/a11y/useKeyWithClickEvents: Esc closes it (above); the click is the same thing for a mouse
    <div
      className={styles.root}
      role="dialog"
      aria-modal="true"
      aria-label={entry.source}
      onClick={(event) => event.target === event.currentTarget && onClose()}
    >
      <div className={styles.bar}>
        <GlassButton
          variant="outline"
          aria-label="Previous picture"
          title="Previous (←)"
          disabled={at === 0}
          onClick={() => step(-1)}
        >
          <ChevronLeft />
        </GlassButton>
        <GlassButton
          variant="outline"
          aria-label="Next picture"
          title="Next (→)"
          disabled={at === entries.length - 1}
          onClick={() => step(1)}
        >
          <ChevronRight />
        </GlassButton>
        <span className={styles.count}>
          {at + 1} of {entries.length}
        </span>
        <div className={styles.actions}>
          {entry.look && (
            <GlassButton
              variant="outline"
              onClick={() => {
                onOpen(entry);
                onClose();
              }}
            >
              <ExternalLink /> Open a copy
            </GlassButton>
          )}
          <GlassButton
            variant="outline"
            disabled={!image}
            onClick={() => image && downloadBlob(image, entry.source)}
          >
            <Download /> Download
          </GlassButton>
          <GlassButton variant="outline" aria-label="Close" onClick={onClose}>
            <X /> Close
          </GlassButton>
        </div>
      </div>
      {url && <img className={styles.image} src={url} alt="" />}
    </div>,
    document.body,
  );
}
