import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { viteSingleFile } from "vite-plugin-singlefile";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    // must come before react(): generates src/routeTree.gen.ts from src/routes/
    tanstackRouter({ target: "react" }),
    react(),
    tailwindcss(),
    // the whole app (code, styles, fonts, the drawing worker) in one HTML file, so it can be hosted as a single object
    viteSingleFile(),
  ],
  // fonts and other assets are written into the file, however large
  build: { assetsInlineLimit: Number.MAX_SAFE_INTEGER },
  // strictPort: fail if the port is taken, instead of quietly moving to another one
  server: {
    port: 3200,
    strictPort: true,
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test-setup.ts"],
    css: { modules: { classNameStrategy: "non-scoped" } },
  },
});
