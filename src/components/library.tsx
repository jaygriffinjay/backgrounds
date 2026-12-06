import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  type ArtEntry,
  addArt,
  downloadBlob,
  getArtImage,
  LIBRARY_KEY,
  libraryAvailable,
  listArt,
  removeArt,
} from "@/lib/library";
import { type Look, lookSchema } from "@/lib/look";
import { readLook } from "@/lib/png-meta";
import styles from "./library.module.css";
import { Muted, Small } from "./typography";

interface LibraryProps {
  /** called with a saved picture's look, to open it as a working copy */
  onOpen: (look: Look) => void;
  className?: string;
}

/** A saved picture's preview, shown from the library's own storage. */
function Preview({ entry }: { entry: ArtEntry }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const made = URL.createObjectURL(entry.preview);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [entry.preview]);
  return <img className={styles.image} src={url} alt="" />;
}

/** Every saved picture, newest first. Clicking one opens a copy to work on; the saved one is never changed. The library lives in this browser. */
export function Library({ onOpen, className }: LibraryProps) {
  const client = useQueryClient();
  const available = useQuery({ queryKey: ["library-available"], queryFn: libraryAvailable });
  const list = useQuery({
    queryKey: LIBRARY_KEY,
    queryFn: listArt,
    enabled: available.data === true,
  });
  const [note, setNote] = useState<string>();
  const picker = useRef<HTMLInputElement>(null);
  const refresh = () => client.invalidateQueries({ queryKey: LIBRARY_KEY });
  const remove = useMutation({ mutationFn: removeArt, onSuccess: refresh });
  const entries = [...(list.data ?? [])].reverse();

  /** With no library to add to, a PNG is just opened: its look becomes the working copy. */
  const openFile = async (picked: FileList | null) => {
    const look = picked?.[0] ? await readLook(picked[0]) : undefined;
    if (look) onOpen(look);
    else setNote("That PNG has no settings in it to open");
  };

  /** Adds PNG files, reading the look each one carries (pictures saved or downloaded from here have it). */
  const importFiles = async (picked: FileList | null) => {
    // copied first: the input is cleared right after, which empties the live list
    const files = Array.from(picked ?? []);
    if (!files.length) return;
    let added = 0;
    for (const file of files) {
      const { added: isNew } = await addArt(file, file.name, await readLook(file));
      if (isNew) added++;
    }
    setNote(`Added ${added} of ${files.length}`);
    refresh();
  };

  if (available.data === false) {
    return (
      <section className={className} aria-label="Library">
        <header className={styles.header}>
          <Small>Library</Small>
        </header>
        <Muted>
          This page can't keep a library here, so Save downloads the PNG instead. Each PNG has its
          settings inside: open one again below.
        </Muted>
        <div className={styles.tools}>
          <button type="button" className={styles.import} onClick={() => picker.current?.click()}>
            <Upload /> Open a PNG
          </button>
          <input
            ref={picker}
            className={styles.file}
            type="file"
            accept="image/png"
            aria-label="Open a PNG"
            onChange={(e) => {
              openFile(e.target.files);
              e.target.value = "";
            }}
          />
          {note && <Muted role="status">{note}</Muted>}
        </div>
      </section>
    );
  }

  return (
    <section className={className} aria-label="Library">
      <header className={styles.header}>
        <Small>Library</Small>
        <Muted>{list.data ? `${list.data.length} saved` : ""}</Muted>
      </header>
      <div className={styles.tools}>
        <button type="button" className={styles.import} onClick={() => picker.current?.click()}>
          <Upload /> Import PNGs
        </button>
        <input
          ref={picker}
          className={styles.file}
          type="file"
          accept="image/png"
          multiple
          aria-label="Import PNGs"
          onChange={(e) => {
            importFiles(e.target.files);
            e.target.value = "";
          }}
        />
        {note && <Muted role="status">{note}</Muted>}
      </div>
      {list.isError && <Muted role="status">Couldn't load the library.</Muted>}
      {list.data && entries.length === 0 && (
        <Muted>
          Nothing saved yet. Press S to save the picture you're looking at. Pictures are kept in
          this browser only; Download keeps a copy anywhere.
        </Muted>
      )}
      <ul className={styles.grid}>
        {entries.map((entry) => (
          <li key={entry.id} className={styles.item}>
            <button
              type="button"
              className={styles.open}
              disabled={!entry.look}
              title={
                entry.look
                  ? `Open a copy of ${entry.source}`
                  : "This picture has no saved settings to open"
              }
              // parsing fills in settings that pictures saved before they existed lack (the camera angles)
              onClick={() => entry.look && onOpen(lookSchema.parse(entry.look))}
            >
              <Preview entry={entry} />
            </button>
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.action}
                aria-label={`Download ${entry.source}`}
                title="Download the full-size picture"
                onClick={async () => {
                  const image = await getArtImage(entry.id);
                  if (image) downloadBlob(image, entry.source);
                }}
              >
                <Download />
              </button>
              <button
                type="button"
                className={styles.action}
                aria-label={`Delete ${entry.source}`}
                title="Delete"
                onClick={() => {
                  if (window.confirm("Delete this saved picture? It can't be brought back.")) {
                    remove.mutate(entry.id);
                  }
                }}
              >
                <Trash2 />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
