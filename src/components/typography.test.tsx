import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { H1, InlineCode } from "./typography";

describe("typography", () => {
  // Checks: a className passed to H1 is kept on the rendered element.
  // Expected: the level-1 heading "Hello" has the class "extra".
  it("passes className through", () => {
    render(<H1 className="extra">Hello</H1>);
    expect(screen.getByRole("heading", { level: 1, name: "Hello" })).toHaveClass("extra");
  });

  // Checks: InlineCode renders a code element.
  // Expected: the element containing "x" is a CODE tag.
  it("renders inline code as a code element", () => {
    render(<InlineCode>x</InlineCode>);
    expect(screen.getByText("x").tagName).toBe("CODE");
  });
});
