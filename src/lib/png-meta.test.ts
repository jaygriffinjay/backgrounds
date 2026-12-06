import { describe, expect, it } from "vitest";
import { newLook } from "./look";
import { embedLook, readLook } from "./png-meta";

// the smallest valid PNG: a 1x1 pixel
const PIXEL = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==",
  ),
  (c) => c.charCodeAt(0),
);

describe("png-meta", () => {
  // Checks: a look written into a PNG, then read back.
  // Expected: the same look comes out, and the picture's own bytes are all still there after the header.
  it("carries a look inside a PNG", async () => {
    const look = newLook();
    look.text.content = "Cold Orbit é ✓";
    const png = embedLook(new Blob([PIXEL]), look);
    expect(await readLook(png)).toEqual(look);
    const bytes = new Uint8Array(await png.arrayBuffer());
    expect(Array.from(bytes.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(bytes.length).toBeGreaterThan(PIXEL.length);
    expect(Array.from(bytes.subarray(bytes.length - 12))).toEqual(
      Array.from(PIXEL.subarray(PIXEL.length - 12)),
    );
  });

  // Checks: a plain PNG, and something that isn't a PNG.
  // Expected: there is no look to read.
  it("finds nothing in files without one", async () => {
    expect(await readLook(new Blob([PIXEL]))).toBeUndefined();
    expect(await readLook(new Blob(["hello"]))).toBeUndefined();
  });
});
