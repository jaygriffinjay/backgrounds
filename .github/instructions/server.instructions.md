---
description: "Use when writing or editing the API: the Bun server, tRPC procedures, Zod schemas, or the client that calls them."
applyTo: "{server/**,src/lib/trpc.ts}"
paths: ["server/**", "src/lib/trpc.ts"]
---

# API (tRPC + Zod)

The Bun server in `server/` serves a tRPC router at `/trpc`. In dev, Vite proxies `/trpc` to it; the port is set once in `server/config.ts`. The browser never imports server code.

## Rules

1. **Every procedure is in `server/router.ts`** (split into sub-routers in their own files once it grows, merged there), built from `publicProcedure` in `server/trpc.ts`.
2. **Every input is a Zod schema**, passed to `.input()`. Never trust the shape of a request. Outputs are plain, serializable values.
3. **The client imports only `type AppRouter`** (`import type`), never a value from `server/`. Keep it that way, or server code ends up in the browser bundle.
4. **Call procedures with `useTRPC()`** and TanStack Query: `useQuery(trpc.x.queryOptions(input))`, `useMutation(trpc.x.mutationOptions())`. Don't use `fetch` against `/trpc` directly.
5. **Queries read, mutations write.** A procedure that changes anything is a `.mutation()`.
6. **Test procedures through `appRouter.createCaller({})`**, with no HTTP (see `tests.instructions.md`). Add a context to `initTRPC` only when a procedure needs one (the user, a database), and pass it to `createCaller`.
7. **Secrets and environment values are read only in `server/`** and never exposed to the client. Only variables prefixed `VITE_` reach the browser, and they are public.
