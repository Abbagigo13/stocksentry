import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The API runs on :4000. In dev the browser only talks to this server, so
// `/api/*` is proxied through (no CORS, and it works behind a preview host).
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    allowedHosts: true,
    proxy: {
      "/api": { target: "http://localhost:4000", changeOrigin: true },
    },
  },
});
