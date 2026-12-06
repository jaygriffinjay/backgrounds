import { z } from "zod";
import { publicProcedure, router } from "./trpc";

export const appRouter = router({
  library: router({
    /** Every saved picture, oldest first. */
    list: publicProcedure.query(({ ctx }) => ctx.library.list()),

    /** Deletes a saved picture and its files. */
    remove: publicProcedure
      .input(z.object({ id: z.string().regex(/^[0-9a-f]{16}$/) }))
      .mutation(async ({ input, ctx }) => ({ removed: await ctx.library.remove(input.id) })),
  }),
});

/** The client imports only this type, never server code. */
export type AppRouter = typeof appRouter;
