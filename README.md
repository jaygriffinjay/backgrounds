# Backgrounds

![A 3×3 mosaic of backgrounds, each from a different simulation](docs/mosaic.jpg)

Makes backgrounds from a simulation. A chaotic system (an attractor map, a 3D flow like Lorenz, or a swirling flow
field) is drawn as light on the graphics card, with a backdrop
under it and optional words over it. Press Play and the numbers behind the picture drift, so the shape morphs;
pause and capture the moment, up to 8K. Everything you save is kept in a library, with the settings that made it.

Made from react-app-template.

```sh
bun install
bun dev
```

Open http://localhost:3200. It needs WebGPU for Play and for fast saves; without it, stills are drawn on the
processor.

It's a static app: there is no server. `bun run build` makes one file, `dist/index.html` (about 900 KB, 370 KB
gzipped), with the code, styles, fonts and drawing worker all inside it. Put it on any host, such as an R2 bucket,
under any name or path; it works from wherever it is served (it needs https for WebGPU). Everything is drawn on the
visitor's own graphics card, and the library is kept in their browser.

## Using it

- **Space** plays or pauses. **N** makes a new look, and **G / C / B / T** reroll just the shape, colors, backdrop or text font.
- The four tabs (**1 2 3 4**) hold the controls. **Shift + 1 2 3 4** locks a part so rerolls leave it alone.
- **F** goes fullscreen, to just watch. **S** saves to the library and **D** downloads a PNG, in fullscreen too.
- **?** lists every key.

## How it works

- A **recipe** is a formula, up to four numbers, mirrors, zoom, turn, a camera angle (for the 3D formulas) and colors.
  The same recipe draws the same picture at any size. The formulas are three families: **maps** (Clifford, de Jong,
  Svensson, Gumowski–Mira, Ikeda, Hopalong), **flows** (Lorenz, Rössler, Aizawa, Thomas, Halvorsen, seen from a
  camera) and a **flow field** (points carried along a swirling current). `src/lib/sim/families.ts` holds each one's
  number names, ranges and settings. A **look** is a recipe plus a backdrop and the text settings.
- `src/lib/sim/` draws a recipe: `gpu.ts` and `gpu-shaders.ts` on the graphics card, `attractor.ts` and a worker on the
  processor as the fallback. `drift.ts` is the wandering of the four numbers while playing.
- `src/lib/compose.ts` puts a saved picture together: backdrop, the simulation's light screened over it, then the words.
  The live view uses the same text drawing, and CSS draws the same backdrop and blend.
- The library is kept in the browser (IndexedDB, `src/lib/library.ts`): the full PNG, a small preview and the look.
  Nothing is uploaded. Because browser storage can be cleared, saved and downloaded PNGs carry their look inside the
  file (`src/lib/png-meta.ts`), so **Import PNGs** puts them back, on any machine, and they open again for editing.

Conventions are in [CLAUDE.md](CLAUDE.md).
