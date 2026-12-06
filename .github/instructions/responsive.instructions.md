---
description: "Use when anything should differ between mobile and desktop, or between narrow and wide windows. Covers the device variants and when to use a container query instead."
applyTo: "**/*.{tsx,ts,css}"
paths: ["**/*.{tsx,ts,css}"]
---

# Mobile, desktop and width

Separate questions. Never use one as a stand-in for another.

| Question                                                                        | Answer with                                                                             | Defined in             |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------- |
| **Is the main input a finger?** A phone or tablet, versus a mouse or trackpad   | `touch:` in CSS                                                                         | `globals.css`          |
| **Is it a phone in the hand?** Touch, and the screen's shorter side under 600px | `handheld:` in CSS                                                                      | `globals.css`          |
| **How much room does the page have?**                                           | A Tailwind breakpoint (`md:`, `lg:`), or a named one added to `@theme` in `globals.css` | `globals.css`          |
| **How much room does this component have?**                                     | A container query                                                                       | The component's module |

## Rules

1. **Input-dependent behaviour uses `touch:`.** Controls that always show instead of on hover, 16px inputs, tap targets. A touch laptop and an iPad with a trackpad are not touch: their main input is the trackpad.
2. **One-handed, small-screen behaviour uses `handheld:`.** A drawer from the bottom instead of a modal, thumb-reach placement. A tablet is touch but not handheld; a desktop is never handheld, however narrow its window.
3. **Layout follows the width.** Columns, a sticky header, a sidebar: use a breakpoint, not a device check.
4. **Never write the device queries by hand.** No `(hover: none)` or `(pointer: coarse)` outside `globals.css`. In a CSS module, use `@apply touch:…` or nest `@variant touch { … }` inside the rule.
5. **Prefer CSS for what's on screen from the start.** A JS media-query hook says no in the first render, so a phone renders once as a desktop. That's fine for what opens after a tap; for what's visible on load, use the CSS variants, which don't flash.

## Testing

Check a phone (portrait and landscape), a tablet, and a desktop at a narrow and a wide window. Browser dev tools' device mode switches the pointer to coarse, so it covers phones and tablets without one.
