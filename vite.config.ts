import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  plugins: [react(), tailwindcss()],
  base: "./",
  server: {
    proxy: {
      "/api": { target: "http://127.0.0.1:3000", ws: true },
      // The embed bridge and its docs are served by the app server.
      "/v1": { target: "http://127.0.0.1:3000" },
    },
  },
});
