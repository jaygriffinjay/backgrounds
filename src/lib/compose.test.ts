import { describe, expect, it } from "vitest";
import { gradientLine } from "./compose";

describe("gradientLine", () => {
  // Checks: 90 degrees, which in CSS runs left to right.
  // Expected: from the left edge to the right edge, along the middle.
  it("runs left to right at 90 degrees", () => {
    const line = gradientLine(1600, 900, 90);
    expect(line.x0).toBeCloseTo(0, 5);
    expect(line.x1).toBeCloseTo(1600, 5);
    expect(line.y0).toBeCloseTo(450, 5);
    expect(line.y1).toBeCloseTo(450, 5);
  });

  // Checks: 180 degrees, which in CSS runs top to bottom.
  // Expected: from the top edge to the bottom edge, down the middle.
  it("runs top to bottom at 180 degrees", () => {
    const line = gradientLine(1600, 900, 180);
    expect(line.y0).toBeCloseTo(0, 5);
    expect(line.y1).toBeCloseTo(900, 5);
    expect(line.x0).toBeCloseTo(800, 5);
  });

  // Checks: a diagonal, where CSS makes the line just long enough that the corners get the end colors.
  // Expected: the line passes through the center, and its length is |w sin a| + |h cos a|.
  it("passes through the center and reaches the corners on a diagonal", () => {
    const { x0, y0, x1, y1 } = gradientLine(1600, 900, 45);
    expect((x0 + x1) / 2).toBeCloseTo(800, 5);
    expect((y0 + y1) / 2).toBeCloseTo(450, 5);
    expect(Math.hypot(x1 - x0, y1 - y0)).toBeCloseTo(
      1600 * Math.sin(Math.PI / 4) + 900 * Math.cos(Math.PI / 4),
      5,
    );
  });
});
