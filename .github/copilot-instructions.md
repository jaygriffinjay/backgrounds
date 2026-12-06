You are an AI assistant helping build a modern client-side web app. Follow these rules strictly.

## Stack

- **Runtime and tooling**: Bun (package manager, scripts), Vite 8, TypeScript 7 (`tsc` is the native compiler)
- **UI**: React 19, TanStack Router (file-based, `src/routes/`)
- **Styling**: Tailwind CSS v4 (`@theme inline` config in `src/styles/globals.css`), CSS modules
- **Components**: shadcn/ui (Base UI, `base-rhea` style) + custom typography components
- **Theming**: One theme, defined in `:root` in globals.css. The app is dark-toned (navy + blue), but there are no light/dark modes and no theme switcher.
- **Colors**: oklch or hex, single palette of CSS variables in `:root`
- **Data**: no server. Everything runs in the browser and the library is kept in IndexedDB (`src/lib/library.ts`). TanStack Query on the client, Zod 4 for anything parsed from outside (saved looks, imported files)
- **Tests**: Vitest (jsdom, Testing Library)
- **Lint and format**: Biome
- **Utilities**: `cn()` from `@/lib/utils` (clsx + tailwind-merge)

## Golden Rules

1. **Never invent, assemble.** Use existing components from `@/components/typography` and `@/components/ui/`. Inspect their exports and source files before creating anything new.
2. **No inline styling in JSX.** No `style={{}}` and no Tailwind class strings in `className`; styles live in a co-located CSS module (see `.github/instructions/`). Exceptions: shadcn files in `src/components/ui/` keep their Tailwind classes inline, and `style` may set CSS custom properties to pass a runtime value (from data or measurement) to the module, which does the styling with `var()`.
3. **Use `cn()` for all dynamic class logic.** Never concatenate class strings manually.
4. **All components accept `className`.** Callers override defaults by passing a class from their own CSS module.
5. **This is a client-side app.** No server components and no `"use client"`. There is no backend: the app is static files, so it can be hosted anywhere.
6. **Use the typography system for text.** Use `<H1>`, `<Paragraph>`, `<Bold>`, etc. from `@/components/typography` instead of raw text tags.
7. **Links use TanStack Router's `<Link>` directly**, styled with a CSS module class. For a standard inline text link, `@apply link;` (utility in `src/styles/link.css`).
8. **Fonts are CSS variables, not Tailwind classes.** Set them in the CSS module with `font-family: var(--font-name);`. The variables are defined in `globals.css`. Code (`pre`, `code`, `kbd`) already uses the mono font via `--font-mono`.
9. **Use theme colors.** Use semantic tokens (`text-foreground`, `bg-background`, `text-muted-foreground`, `bg-muted`, `text-primary`, `bg-primary`, `text-destructive`, etc.). There's only one theme, so never write mode-specific styles (`dark:` variants or light-mode overrides).
10. **Shadcn components use direct imports.** No barrel file; import from the specific path: `import { Button } from "@/components/ui/button"`.
11. **Restyle shadcn components in their own file.** To change how a shadcn component looks app-wide, edit its Tailwind classes directly in `src/components/ui/<name>.tsx`. Don't add global CSS overrides that target `[data-slot=...]`, and don't wrap it just to restyle. (Re-adding a component with `--overwrite` discards these edits.) Focusable components use `focus-visible:focus-ring` (utility in `src/styles/focus.css`) instead of shadcn's default halo.
12. **Adding a shadcn component:** `bunx --bun shadcn@latest add <name>`, then check the generated file. The CLI doesn't install its dependencies, and it may write a wrong `cn` import (it must be `@/lib/utils`).
13. **Don't escape apostrophes or quotes in JSX text.** Write `doesn't`, never `doesn&apos;t` (or `&quot;`, `&#39;`). It isn't needed and makes the text harder to read and edit.
14. **No backend.** Don't add a server, API routes or secrets. Anything that must persist goes in the browser (`src/lib/library.ts`) or is downloaded.

## File Structure

```
src/
  main.tsx          # Router and Query providers
  routes/           # Pages (TanStack Router, file-based); __root.tsx is the shell
                    # routeTree.gen.ts is generated; never edit it
  components/
    typography.tsx  # All text components (H1–H6, Paragraph, InlineCode, …) in one file
    typography.module.css  # The type scale, commented, in one place
    ui/             # shadcn components (direct imports, no barrel)
  lib/
    utils.ts        # cn() utility
    query.ts        # the TanStack Query client
    library.ts      # the picture library (IndexedDB)
    sim/            # the simulation: formulas, GPU and CPU drawing
  styles/           # globals.css (theme, base styles), link.css, focus.css
```

## Commands

- `bun dev`: the Vite dev server
- `bun run test` (Vitest, watch) or `bun run test:run`. A plain `bun test` is Bun's own runner, not Vitest.
- `bun run check` / `bun run fix`: Biome lint and format (the Stop hook already does this; run by hand only for a one-off)
- `bun run build`: typecheck, then production build

## Workflow

- **Checks run on their own; never run them yourself.** A `Stop` hook (`.claude/settings.json` → `scripts/check.ts --hook`) runs Biome (with fixes), the typecheck and the tests at the end of every turn that changed files. It is silent when everything passes. If anything fails it blocks with the output, and you fix it. Don't run `tsc`, `biome`, `vitest` or `vite build` to check your work. Run a single test or file only to debug a specific failure.
- A pre-commit hook runs the same checks over the whole project, and CI also runs the build. The full build never runs in the per-turn loop.
- The developer checks UI changes in the browser.
- Don't start or stop dev servers. The developer has one open.
- Biome formats this project (double quotes, semicolons, 100 columns). Run `bun run fix` instead of formatting by hand.

## Git

- Never add a `Co-authored-by` trailer (or any Copilot or AI attribution) to commit messages.

## Scratch

- `scratch/` (gitignored) is for working files: temp files, scripts, and copies of things to read. Use it instead of `/tmp`.
- The developer may edit a plan directly. Before implementing a plan, read the file again: their edits are the final say.
- Text search skips gitignored files, so search `scratch/` with ignored files included, or read the file directly.

## Working style

- Build in small slices that work end to end. Prefer simple over clever; don't build infrastructure ahead of need.
- Ask before large changes, schema changes, deletions, commits and pushes. Explain what you're about to do in plain terms.
- Don't merge in ideas that weren't asked for. Propose them separately.
