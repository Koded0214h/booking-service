import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  build: { chunkSizeWarningLimit: 800 }, // Three.js, loaded separately from the page
  server: {
    // While developing, the page is on port 5173 and the API on another one.
    proxy: { "/api": process.env.API_URL ?? "http://localhost:8000" },
  },
});
