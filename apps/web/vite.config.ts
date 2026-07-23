import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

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
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Keep our hand-written public/manifest.webmanifest + index.html link.
      manifest: false,
      registerType: "prompt",
      injectRegister: "auto",
      includeAssets: [
        "favicon.png",
        "logo.png",
        "icons/icon-192.png",
        "icons/icon-512.png",
        "icons/icon-512-maskable.png",
        "icons/apple-touch-icon.png",
        "manifest.webmanifest",
        "og/og-image.jpg",
        "og/preview.jpg",
        "og/preview.mp4",
        "og/preview.webm",
        "robots.txt",
        "sitemap.xml",
      ],
      workbox: {
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        skipWaiting: false,
        clientsClaim: true,
        importScripts: ["/push-sw.js"],
        // Keep OG video/image network-first for messenger crawlers after deploy.
        globPatterns: ["**/*.{js,css,html,ico,png,svg,jpg,jpeg,webmanifest,woff2,woff}"],
        runtimeCaching: [
          {
            // Never cache API / SSE — auth-sensitive and streaming.
            urlPattern: ({ url }) => url.pathname.startsWith("/api/"),
            handler: "NetworkOnly",
          },
        ],
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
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
