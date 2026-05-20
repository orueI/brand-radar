import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "path";

export default defineConfig({
  plugins: [tailwindcss(), svelte()],
  resolve: {
    alias: {
      "@repo/api": resolve(__dirname, "../../apps/api/src"),
      "@repo/db": resolve(__dirname, "../../packages/db/src"),
      "$lib": resolve(__dirname, "src/lib"),
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "../../dist/apps/frontend",
    emptyOutDir: true,
  },
});
