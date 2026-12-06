import { initTRPC } from "@trpc/server";
import type { Library } from "./art";

/** What every procedure can reach: the picture library. Tests pass their own. */
export interface Context {
  library: Library;
}

const t = initTRPC.context<Context>().create();

export const router = t.router;
export const publicProcedure = t.procedure;
