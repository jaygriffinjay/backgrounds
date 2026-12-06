// The picture library, kept in this browser (IndexedDB): nothing is uploaded anywhere. Each picture is stored whole,
// with a small preview for browsing and the look that made it, so it can be opened again.
//
// A picture's id is the first 16 hex of its content's sha256, so saving the same picture twice keeps one.

import type { Look } from "./look";

/** One saved picture. */
export interface ArtEntry {
  id: string;
  /** the name it was saved with, e.g. "background-3733309353-4K.png" */
  source: string;
  width: number;
  height: number;
  addedAt: string;
  /** what made it: open it again to change it, or draw it bigger */
  look?: Look;
  /** a small JPEG for browsing */
  preview: Blob;
}

/** The TanStack Query key the list lives under. */
export const LIBRARY_KEY = ["library"] as const;

const PREVIEW_WIDTH = 1600;

let database: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("backgrounds", 1);
    request.onupgradeneeded = () => {
      // entries and previews are listed together; the full pictures are big, so they sit apart and are fetched one at a time
      request.result.createObjectStore("entries", { keyPath: "id" });
      request.result.createObjectStore("images");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      database = undefined;
      reject(request.error);
    };
  });
  return database;
}

/** Whether this page can keep a library: some hosts run a page in a sandbox with no storage of its own. */
export async function libraryAvailable(): Promise<boolean> {
  try {
    await open();
    return true;
  } catch {
    return false;
  }
}

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

const finished = (transaction: IDBTransaction) =>
  new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });

async function contentId(png: Blob): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", await png.arrayBuffer());
  return Array.from(new Uint8Array(digest).slice(0, 8), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
}

/** The picture's size and a small JPEG of it. */
async function previewOf(png: Blob): Promise<{ width: number; height: number; preview: Blob }> {
  const bitmap = await createImageBitmap(png);
  const { width, height } = bitmap;
  const scale = Math.min(1, PREVIEW_WIDTH / width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const preview = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error("Couldn't make a preview"))),
      "image/jpeg",
      0.85,
    ),
  );
  return { width, height, preview };
}

/** Every saved picture, oldest first. */
export async function listArt(): Promise<ArtEntry[]> {
  const db = await open();
  const entries: ArtEntry[] = await done(db.transaction("entries").objectStore("entries").getAll());
  return entries.sort((a, b) => a.addedAt.localeCompare(b.addedAt));
}

/** What adding a picture did: the entry, and whether it was new. */
export interface AddResult {
  entry: ArtEntry;
  added: boolean;
}

/** Adds a PNG. `source` is the name it came with; `look` is what made it. A picture already in the library (same content) isn't added twice. */
export async function addArt(png: Blob, source: string, look?: Look): Promise<AddResult> {
  const db = await open();
  const id = await contentId(png);
  const known: ArtEntry | undefined = await done(
    db.transaction("entries").objectStore("entries").get(id),
  );
  if (known) return { entry: known, added: false };

  const entry: ArtEntry = {
    id,
    source,
    ...(await previewOf(png)),
    addedAt: new Date().toISOString(),
    look,
  };
  const transaction = db.transaction(["entries", "images"], "readwrite");
  transaction.objectStore("entries").put(entry);
  transaction.objectStore("images").put(png, id);
  await finished(transaction);
  // ask the browser not to clear the library when disk space runs low (it may decline; that's fine)
  navigator.storage?.persist?.().catch(() => {});
  return { entry, added: true };
}

/** The full-size picture. */
export async function getArtImage(id: string): Promise<Blob | undefined> {
  const db = await open();
  return done(db.transaction("images").objectStore("images").get(id));
}

/** Deletes a picture and its preview. */
export async function removeArt(id: string): Promise<void> {
  const db = await open();
  const transaction = db.transaction(["entries", "images"], "readwrite");
  transaction.objectStore("entries").delete(id);
  transaction.objectStore("images").delete(id);
  await finished(transaction);
}

/** Starts a download of a blob under a name. */
export function downloadBlob(blob: Blob, name: string): void {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
