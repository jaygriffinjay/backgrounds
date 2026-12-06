import { describe, expect, it } from "vitest";
import { backgroundCss, hslToHex, randomBackground } from "./color";

describe("hslToHex", () => {
  // Checks: pure red converts to its hex.
  // Expected: "#ff0000"
  it("converts red", () => {
    expect(hslToHex(0, 100, 50)).toBe("#ff0000");
  });

  // Checks: zero lightness is black whatever the hue.
  // Expected: "#000000"
  it("converts black", () => {
    expect(hslToHex(200, 60, 0)).toBe("#000000");
  });
});

describe("backgroundCss", () => {
  // Checks: matching ends give a flat color, not a gradient.
  // Expected: "#101010"
  it("returns a flat color when both ends match", () => {
    expect(backgroundCss({ from: "#101010", to: "#101010", angle: 90 })).toBe("#101010");
  });

  // Checks: different ends give a linear gradient at the angle.
  // Expected: "linear-gradient(45deg, #000000, #ffffff)"
  it("returns a gradient otherwise", () => {
    expect(backgroundCss({ from: "#000000", to: "#ffffff", angle: 45 })).toBe(
      "linear-gradient(45deg, #000000, #ffffff)",
    );
  });
});

describe("randomBackground", () => {
  // Checks: the random background is always dark, so the white artwork keeps its contrast.
  // Expected: both ends have a red, green and blue channel at or below 0x60 across many draws.
  it("stays dark", () => {
    for (let i = 0; i < 200; i++) {
      const { from, to } = randomBackground();
      for (const hex of [from, to]) {
        const channels = [1, 3, 5].map((n) => Number.parseInt(hex.slice(n, n + 2), 16));
        expect(Math.max(...channels)).toBeLessThanOrEqual(0x60);
      }
    }
  });
});
