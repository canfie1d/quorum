import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: {
      "/api": "http://127.0.0.1:4780",
    },
  },
  resolve: {
    alias: {
      "@quorum/schema": path.resolve(here, "../../packages/schema/src/index.ts"),
      "@quorum/catalog": path.resolve(here, "../../packages/catalog/src/index.ts"),
    },
  },
});
