import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

/** Read a single key from the monorepo root `.env` (docker-compose source of truth). */
function readRootEnv(key: string): string | undefined {
  const envPath = path.join(rootDir, ".env");
  if (!existsSync(envPath)) return undefined;
  const line = readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .find((entry) => entry.startsWith(`${key}=`));
  if (!line) return undefined;
  return line.slice(key.length + 1).trim().replace(/^['"]|['"]$/g, "");
}

const gatewayPort = process.env.GATEWAY_PORT ?? readRootEnv("GATEWAY_PORT") ?? "8080";
const proxyTarget =
  process.env.VITE_API_PROXY ??
  readRootEnv("VITE_API_PROXY") ??
  `http://localhost:${gatewayPort}`;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    sourcemap: false,
    target: "es2022",
    cssCodeSplit: true,
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    strictPort: true,
    watch: {
      usePolling: true,
    },
    proxy: {
      "/api": {
        // Docker compose web service sets VITE_API_PROXY=http://api-gateway:8000.
        // Host-side `npm run dev` follows GATEWAY_PORT from the root `.env`.
        target: proxyTarget,
        changeOrigin: true,
      },
    },
  },
});
