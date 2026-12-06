---
description: "Use when writing or editing tests. Covers the test setup and the conventions for how tests are written and commented."
applyTo: "**/*.test.{ts,tsx}"
paths: ["**/*.test.{ts,tsx}"]
---

# Tests

Vitest, run with `bun run test` (watch) or `bun run test:run`. Not `bun test`, which is Bun's own runner. Tests sit next to what they test as `*.test.ts` or `*.test.tsx`. `src/test-setup.ts` runs before each file: it loads the jest-dom matchers and unmounts rendered components after each test. Component tests use Testing Library and query by role or text, the way a user would. Procedures are tested through `appRouter.createCaller({})`, with no HTTP.

## Rules

1. **One test checks one thing.** One behaviour, usually one `expect`. Prefer several small tests over one test with many assertions.
2. **Keep tests readable.** Plain data and direct assertions. Describe fixtures with a short comment (a tree sketch works well).
3. **Every test has a comment above it** with two lines: `// Checks:` what it tests, and `// Expected:` the outcome with concrete values.
4. **Modules that read the environment at import** are loaded fresh in the test: `vi.resetModules()`, set the variable with `vi.stubEnv`, then `await import(...)`. Stubs are undone after each test.
5. **Never reach a real network or server.** A test that needs a response stubs `fetch` itself, or calls the router directly.

## Example

```ts
// Checks: hello greets by name.
// Expected: { greeting: "Hello, Ada!" }
it("greets by name", async () => {
  expect(await caller.hello({ name: "Ada" })).toEqual({ greeting: "Hello, Ada!" });
});
```
