import { describe, expect, it } from "vitest";
import { fontStylesheetUrl, pickWeight } from "./google-fonts";

describe("fontStylesheetUrl", () => {
  // Checks: the URL asks Google for one weight of one family, limited to the title's glyphs.
  // Expected: family "Space Grotesk:wght@500", text "Hi", display swap.
  it("builds a subsetted stylesheet URL", () => {
    const url = new URL(fontStylesheetUrl("Space Grotesk", 500, "Hi"));
    expect(url.searchParams.get("family")).toBe("Space Grotesk:wght@500");
    expect(url.searchParams.get("text")).toBe("Hi");
    expect(url.searchParams.get("display")).toBe("swap");
  });
});

describe("pickWeight", () => {
  // Checks: the preferred weight is used when the font has it.
  // Expected: 500
  it("keeps the preferred weight when available", () => {
    expect(pickWeight([300, 400, 500, 700], 500)).toBe(500);
  });

  // Checks: a font without the preferred weight gets the nearest one.
  // Expected: 400, the only weight of a single-weight font.
  it("falls back to the nearest weight", () => {
    expect(pickWeight([400], 700)).toBe(400);
  });
});
