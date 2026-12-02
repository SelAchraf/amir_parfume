import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [tailwindcss(), reactRouter()],
  resolve: { tsconfigPaths: true },
  server: {
    port: 5173,
    // Same-origin API in dev, as in production behind nginx (ARCHITECTURE.md §1).
    proxy: { "/api": "http://localhost:4000" },
  },
});
