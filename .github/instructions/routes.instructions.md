---
description: "Use when adding or editing pages under src/routes. Covers TanStack Router's file-based routing, the generated route tree, and where a route's data comes from."
applyTo: "src/routes/**"
paths: ["src/routes/**"]
---

# Routes

TanStack Router, file-based. The Vite plugin turns `src/routes/` into `src/routeTree.gen.ts` while the dev server or a build runs.

## Rules

1. **Never edit `src/routeTree.gen.ts`.** It's generated and excluded from Biome. Add, rename or delete a file in `src/routes/` and it updates.
2. **A route file exports `Route`**: `export const Route = createFileRoute("/path")({ component: Page })`. The path string is checked against the generated tree, so a mismatch is a type error, not a runtime surprise.
3. **File names are URLs.** `about.tsx` is `/about`, `posts/index.tsx` is `/posts`, `posts/$id.tsx` is `/posts/:id`. `__root.tsx` is the shell around every page. A folder or file starting with `-` is ignored by the router, so co-locate helpers there (`-components/`).
4. **Each route file has its own CSS module**, like any other `.tsx` file (`about.tsx` → `about.module.css`).
5. **Fetch data with tRPC and TanStack Query**, through `useTRPC()` (see `server.instructions.md`). Use a route `loader` only to prefetch into the query client, so the page and the loader share one cache.
6. **Links use `<Link to="/about">`** from `@tanstack/react-router`, with a module class that does `@apply link;`. Never a plain `<a href>` for an in-app page.
7. **Search params and path params are validated.** Use `validateSearch` with a Zod schema for search params instead of reading `window.location`.
