import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { SERVER_PORT, WEB_PORT } from "./server/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    // must come before react(): generates src/routeTree.gen.ts from src/routes/
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
  ],
  // strictPort: fail if the port is taken, instead of quietly moving to another one
  server: {
    port: WEB_PORT,
    strictPort: true,
    // saving a picture writes into art/, which must not reload the page and lose what you were looking at
    watch: { ignored: ["**/art/**"] },
    proxy: {
      "/trpc": `http://localhost:${SERVER_PORT}`,
      "/api": `http://localhost:${SERVER_PORT}`,
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
    css: { modules: { classNameStrategy: "non-scoped" } },
  },
});
