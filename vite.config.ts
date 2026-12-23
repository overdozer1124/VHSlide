import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
/** public/manual/ is a static site of folders; the dev server does not look
 * for index.html inside public folders, so point it there. */
const manualPages: Plugin = {
  name: "manual-pages",
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      req.url = req.url?.replace(
        /^(\/manual\/(?:[^?#]*\/)?)(?=$|\?)/,
        "$1index.html",
      );
      next();
    });
  },
};
export default defineConfig({
  plugins: [react(), tailwindcss(), manualPages],
  base: "./",
  server: {
    proxy: {
      "/api": { target: "http://127.0.0.1:3000", ws: true },
      // The embed bridge and its docs are served by the app server.
      "/v1": { target: "http://127.0.0.1:3000" },
    },
  },
});
