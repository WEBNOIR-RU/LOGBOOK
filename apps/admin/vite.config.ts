import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function readRootEnv(key: string): string | undefined {
  const envPath = path.join(rootDir, ".env");
  if (!existsSync(envPath)) return undefined;
  const line = readFileSync(envPath, "utf8")
    .split(/\r?\n/)
    .find((entry) => entry.startsWith(`${key}=`));
  if (!line) return undefined;
  return line.slice(key.length + 1).trim().replace(/^['"]|['"]$/g, "");
}

const adminApiPort =
  process.env.ADMIN_API_PORT ?? readRootEnv("ADMIN_API_PORT") ?? "8010";
const proxyTarget =
  process.env.VITE_API_PROXY ??
  readRootEnv("VITE_ADMIN_API_PROXY") ??
  `http://localhost:${adminApiPort}`;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    sourcemap: false,
    target: "es2022",
    cssCodeSplit: true,
  },
  server: {
    host: "0.0.0.0",
    port: 5174,
    strictPort: true,
    watch: {
      usePolling: true,
    },
    proxy: {
      "/api": {
        target: proxyTarget,
        changeOrigin: true,
      },
    },
  },
});
