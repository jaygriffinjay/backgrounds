import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { artUrl } from "@/lib/art";
import { type Look, lookSchema } from "@/lib/look";
import { useTRPC } from "@/lib/trpc";
import styles from "./library.module.css";
import { Muted, Small } from "./typography";

interface LibraryProps {
  /** called with a saved picture's look, to open it as a working copy */
  onOpen: (look: Look) => void;
  className?: string;
}

/** Every saved picture, newest first. Clicking one opens a copy to work on; the saved one is never changed. */
export function Library({ onOpen, className }: LibraryProps) {
  const trpc = useTRPC();
  const client = useQueryClient();
  const list = useQuery(trpc.library.list.queryOptions());
  const remove = useMutation(
    trpc.library.remove.mutationOptions({
      onSuccess: () => client.invalidateQueries({ queryKey: trpc.library.list.queryKey() }),
    }),
  );
  const entries = [...(list.data ?? [])].reverse();

  return (
    <section className={className} aria-label="Library">
      <header className={styles.header}>
        <Small>Library</Small>
        <Muted>{list.data ? `${list.data.length} saved` : ""}</Muted>
      </header>
      {list.isError && <Muted role="status">Couldn't load the library.</Muted>}
      {list.data && entries.length === 0 && (
        <Muted>Nothing saved yet. Press S to save the picture you're looking at.</Muted>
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
              <img
                className={styles.image}
                src={artUrl(entry.id, "preview")}
                alt=""
                loading="lazy"
              />
            </button>
            <button
              type="button"
              className={styles.remove}
              aria-label={`Delete ${entry.source}`}
              onClick={() => {
                if (window.confirm("Delete this saved picture and its files?")) {
                  remove.mutate({ id: entry.id });
                }
              }}
            >
              <Trash2 />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
