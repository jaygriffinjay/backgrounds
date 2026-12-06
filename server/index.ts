import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { lookSchema } from "../src/lib/look";
import { createLibrary } from "./art";
import { SERVER_PORT } from "./config";
import { appRouter } from "./router";

// relative to the project root, which is where `bun dev` runs
const library = createLibrary("art");

/** POST /api/art?name=<file name>, body = the PNG, x-look header = the look that made it: adds it to the library, answers with its entry. */
async function saveArt(req: Request): Promise<Response> {
  const name = new URL(req.url).searchParams.get("name") || "picture.png";
  try {
    const header = req.headers.get("x-look");
    const look = header ? lookSchema.parse(JSON.parse(header)) : undefined;
    const result = await library.add(new Uint8Array(await req.arrayBuffer()), name, look);
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 500 });
  }
}

/** GET /api/art/<id>.png or <id>.preview.jpg: one of the library's images. */
function artFile(pathname: string): Response {
  const path = library.filePath(pathname.slice("/api/art/".length));
  if (!path) return new Response("Not found", { status: 404 });
  // an id is the hash of the content, so a file never changes: it can be cached for good
  return new Response(Bun.file(path), {
    headers: { "cache-control": "public, max-age=31536000, immutable" },
  });
}

const server = Bun.serve({
  port: SERVER_PORT,
  // 8K pictures from the workspace run to tens of megabytes
  maxRequestBodySize: 512 * 1024 * 1024,
  fetch: (req) => {
    const { pathname } = new URL(req.url);
    if (req.method === "POST" && pathname === "/api/art") return saveArt(req);
    if (req.method === "GET" && pathname.startsWith("/api/art/")) return artFile(pathname);
    return fetchRequestHandler({
      endpoint: "/trpc",
      req,
      router: appRouter,
      createContext: () => ({ library }),
    });
  },
});

console.log(`tRPC server on ${server.url}`);
