import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

export default defineConfig(({ mode }) => {
  // Only PORT is read here. Nothing from .env is passed to the browser.
  const port = loadEnv(mode, root, "PORT").PORT ?? "3001";
  return {
    plugins: [react()],
    server: {
      port: 5173,
      strictPort: true,
      // The browser asks Vite for /api/..., and Vite passes it to our server.
      proxy: { "/api": `http://127.0.0.1:${port}` },
    },
  };
});
