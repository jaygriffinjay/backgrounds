// The picture library: finished pictures saved from the workspace, each with the look that made it.
//
// A picture is stored untouched as <id>.png, where <id> is the first 16 hex of its sha256 (the name it will have in
// R2), with a small <id>.preview.jpg for browsing, and listed in manifest.json. A picture already in the library
// (same content, any file name) is not added twice. The images and the manifest are gitignored: the library is yours alone.

import { createHash } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ArtEntry } from "../src/lib/art";
import type { Look } from "../src/lib/look";

async function magick(args: string[]): Promise<string> {
  const proc = Bun.spawn(["magick", ...args], { stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (code !== 0) throw new Error(`magick ${args[0]} failed: ${err.trim()}`);
  return out.trim();
}

/** What adding a picture did: the entry, and whether it was new. */
export interface AddResult {
  entry: ArtEntry;
  added: boolean;
}

const ID = /^[0-9a-f]{16}$/;
const FILE = /^[0-9a-f]{16}(\.preview\.jpg|\.png)$/;

/** The library kept in `dir`. Changes are made one at a time, so two saves at once never lose one. */
export function createLibrary(dir: string) {
  const manifest = join(dir, "manifest.json");
  let queue: Promise<unknown> = Promise.resolve();
  const exclusive = <T>(work: () => Promise<T>): Promise<T> => {
    const next = queue.then(work, work);
    queue = next.catch(() => {});
    return next;
  };

  const list = async (): Promise<ArtEntry[]> =>
    JSON.parse(await readFile(manifest, "utf8").catch(() => "[]"));
  const write = (entries: ArtEntry[]) =>
    writeFile(manifest, `${JSON.stringify(entries, null, 2)}\n`);

  return {
    list,

    /** Adds a PNG. `source` is the name it came with; `look` is what made it, so it can be opened again. */
    add: (bytes: Uint8Array, source: string, look?: Look): Promise<AddResult> =>
      exclusive(async () => {
        const id = createHash("sha256").update(bytes).digest("hex").slice(0, 16);
        const known = (await list()).find((a) => a.id === id);
        if (known) return { entry: known, added: false };

        await mkdir(dir, { recursive: true });
        const original = join(dir, `${id}.png`);
        await writeFile(original, bytes);
        const [width, height] = (await magick([original, "-format", "%w %h", "info:"]))
          .split(" ")
          .map(Number);
        await magick([
          original,
          "-background",
          "black",
          "-alpha",
          "remove",
          "-alpha",
          "off",
          "-resize",
          "1600x",
          "-quality",
          "88",
          join(dir, `${id}.preview.jpg`),
        ]);

        const entry: ArtEntry = {
          id,
          source,
          width: width as number,
          height: height as number,
          addedAt: new Date().toISOString(),
          ...(look && { look }),
        };
        await write([...(await list()), entry]);
        return { entry, added: true };
      }),

    /** Deletes a picture and its files. Returns whether it was there. */
    remove: (id: string): Promise<boolean> =>
      exclusive(async () => {
        if (!ID.test(id)) throw new Error("Not a picture id");
        const entries = await list();
        const kept = entries.filter((a) => a.id !== id);
        if (kept.length === entries.length) return false;
        await write(kept);
        for (const name of [`${id}.png`, `${id}.preview.jpg`]) {
          await unlink(join(dir, name)).catch(() => {});
        }
        return true;
      }),

    /** The path of one of the library's image files, or undefined if the name isn't one. */
    filePath: (name: string): string | undefined => (FILE.test(name) ? join(dir, name) : undefined),
  };
}

export type Library = ReturnType<typeof createLibrary>;
