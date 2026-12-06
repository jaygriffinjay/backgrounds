// Runs Biome, the typecheck and the tests, and says nothing unless one fails.
//
//   bun scripts/check.ts --hook   the Claude Code Stop hook: skips when nothing changed since the
//                                 last passing run; on failure prints the output and exits 2,
//                                 which hands it back to Claude to fix
//   bun scripts/check.ts --all    the pre-commit hook: everything, always; exits 1 on failure
//
// Nobody needs to run this by hand, and agents shouldn't: the hooks do it.

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";

const mode = process.argv.includes("--hook") ? "hook" : "all";
const stampFile = "node_modules/.cache/check-passed";
const maxOutput = 6000;

async function run(cmd: string[]) {
  const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { code, output: `${out}${err}`.trim() };
}

/** Files changed or new since the last commit (not ignored). */
async function changedFiles() {
  const tracked = await run(["git", "diff", "--name-only", "HEAD", "--diff-filter=d"]);
  const untracked = await run(["git", "ls-files", "--others", "--exclude-standard"]);
  return [...tracked.output.split("\n"), ...untracked.output.split("\n")].filter(
    (f) => f && existsSync(f),
  );
}

/** A fingerprint of the working tree's changes: changes whenever any changed file does. */
function fingerprint(files: string[]) {
  const hash = createHash("sha1");
  for (const f of files.sort()) hash.update(`${f}:${statSync(f).mtimeMs}:${statSync(f).size}\n`);
  return hash.digest("hex");
}

if (mode === "hook") {
  // stdin is the hook's JSON. If we're already inside a retry after a block, a second failure
  // is let through rather than looping forever
  const input = JSON.parse((await Bun.stdin.text()) || "{}");
  const retrying = input.stop_hook_active === true;

  const files = await changedFiles();
  if (files.length === 0) process.exit(0);
  const print = fingerprint(files);
  if (existsSync(stampFile) && readFileSync(stampFile, "utf8") === print) process.exit(0);

  // Biome fixes formatting and import order itself, then reports what's left
  const biomeFiles = files.filter((f) => /\.(tsx?|css|json|md)$/.test(f));
  const [biome, tsc, tests] = await Promise.all([
    biomeFiles.length
      ? run(["bunx", "biome", "check", "--write", "--no-errors-on-unmatched", ...biomeFiles])
      : { code: 0, output: "" },
    run(["bunx", "tsc", "--noEmit"]),
    run(["bunx", "vitest", "run", "--reporter=dot"]),
  ]);

  const failures = [
    biome.code !== 0 && `Biome:\n${biome.output}`,
    tsc.code !== 0 && `Typecheck:\n${tsc.output}`,
    tests.code !== 0 && `Tests:\n${tests.output}`,
  ].filter(Boolean) as string[];

  if (failures.length === 0) {
    // re-fingerprint: Biome may have rewritten files
    mkdirSync("node_modules/.cache", { recursive: true });
    writeFileSync(stampFile, fingerprint(await changedFiles()));
    process.exit(0);
  }
  if (retrying) process.exit(0);
  console.error(
    `Checks failed. Fix these before finishing:\n\n${failures.join("\n\n").slice(0, maxOutput)}`,
  );
  process.exit(2);
}

// --all: the whole project, as a gate
const steps: [string, string[]][] = [
  ["Biome", ["bunx", "biome", "check", "."]],
  ["Typecheck", ["bunx", "tsc", "--noEmit"]],
  ["Tests", ["bunx", "vitest", "run", "--reporter=dot"]],
];
const results = await Promise.all(steps.map(([, cmd]) => run(cmd)));
let failed = false;
results.forEach((r, i) => {
  if (r.code !== 0) {
    failed = true;
    console.error(`${steps[i]?.[0]} failed:\n${r.output.slice(0, maxOutput)}\n`);
  }
});
process.exit(failed ? 1 : 0);
