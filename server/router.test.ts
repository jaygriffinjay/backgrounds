import { mkdtemp, readFile, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { createLibrary } from "./art";
import { appRouter } from "./router";

const A = "0123456789abcdef";
const B = "fedcba9876543210";

describe("library", () => {
  let dir: string;
  let caller: ReturnType<typeof appRouter.createCaller>;

  // each test gets its own folder with two pictures in it, so nothing touches art/
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "library-"));
    const entry = (id: string) => ({
      id,
      source: "x.png",
      width: 4,
      height: 3,
      addedAt: "2026-01-01",
    });
    await writeFile(join(dir, "manifest.json"), JSON.stringify([entry(A), entry(B)]));
    for (const id of [A, B]) {
      await writeFile(join(dir, `${id}.png`), "png");
      await writeFile(join(dir, `${id}.preview.jpg`), "jpg");
    }
    caller = appRouter.createCaller({ library: createLibrary(dir) });
  });

  // Checks: listing the library.
  // Expected: both pictures, in the order they were saved.
  it("lists the saved pictures", async () => {
    expect((await caller.library.list()).map((e) => e.id)).toEqual([A, B]);
  });

  // Checks: deleting one picture.
  // Expected: it leaves the manifest and both its files are gone; the other picture is untouched.
  it("removes a picture and its files", async () => {
    expect(await caller.library.remove({ id: A })).toEqual({ removed: true });
    expect((await caller.library.list()).map((e) => e.id)).toEqual([B]);
    await expect(stat(join(dir, `${A}.png`))).rejects.toThrow();
    await expect(stat(join(dir, `${A}.preview.jpg`))).rejects.toThrow();
    expect(await readFile(join(dir, `${B}.png`), "utf8")).toBe("png");
  });

  // Checks: deleting a picture that isn't there, and an id that isn't a picture id.
  // Expected: the first says nothing was removed; the second is rejected before touching anything.
  it("handles a missing picture and a bad id", async () => {
    expect(await caller.library.remove({ id: "aaaaaaaaaaaaaaaa" })).toEqual({ removed: false });
    await expect(caller.library.remove({ id: "../../etc/passwd" })).rejects.toThrow();
  });

  // Checks: which file names the library will hand out.
  // Expected: only <id>.png and <id>.preview.jpg; anything with a path or another extension is refused.
  it("only serves its own image files", () => {
    const library = createLibrary(dir);
    expect(library.filePath(`${A}.png`)).toBe(join(dir, `${A}.png`));
    expect(library.filePath(`${A}.preview.jpg`)).toBe(join(dir, `${A}.preview.jpg`));
    expect(library.filePath("manifest.json")).toBeUndefined();
    expect(library.filePath(`../${A}.png`)).toBeUndefined();
  });
});
