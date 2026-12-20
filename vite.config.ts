import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  server: { port: 8787, strictPort: true },
  plugins: [react(), tailwindcss(), cloudflare({ persistState: { path: ".wrangler/state" } })],
});
