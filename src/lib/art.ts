import type { Look } from "./look";

/** One saved picture in the library. */
export interface ArtEntry {
  /** First 16 hex of the file's sha256: the file name in art/, and what the R2 key will be */
  id: string;
  /** The name it was saved with, e.g. "background-3733309353-4K.png" */
  source: string;
  width: number;
  height: number;
  addedAt: string;
  /** what made it: open it again to change it, or draw it bigger */
  look?: Look;
}

/** A picture's URL on the dev server: the untouched original, or the small preview used for browsing. */
export function artUrl(id: string, kind: "full" | "preview"): string {
  return `/api/art/${id}${kind === "full" ? ".png" : ".preview.jpg"}`;
}
