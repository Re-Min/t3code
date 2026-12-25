// oxlint-disable-next-line effecttsgo/node-builtin-import -- Vite config runs synchronously in Node without an Effect runtime
import * as NodeFS from "node:fs";
// oxlint-disable-next-line effecttsgo/node-builtin-import -- Vite config runs synchronously in Node without an Effect runtime
import * as NodePath from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite-plus";

import { DEV_PROXIED_PATH_PREFIXES } from "@t3tools/shared/devProxy";
import { desktopFrontendPlugin } from "../web/vite/desktopFrontend";

const port = Number(process.env.PORT ?? 5744);
const host = process.env.HOST?.trim() || "127.0.0.1";
const devProxyTarget =
  process.env.T3CODE_DEV_PROXY_TARGET?.trim() ||
  (process.env.T3CODE_PORT
    ? `http://127.0.0.1:${process.env.T3CODE_PORT}`
    : "http://127.0.0.1:3773");

const classicDistDir = NodePath.resolve(import.meta.dirname, "../web/dist");

function classicDevFallbackPlugin() {
  return {
    name: "t3-farm-classic-fallback",
    configureServer(server: {
      middlewares: {
        use: (
          fn: (
            req: { url?: string },
            res: { setHeader: (k: string, v: string) => void; end: (b: string | Buffer) => void },
            next: () => void,
          ) => void,
        ) => void;
      };
    }) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith("/classic.html")) {
          next();
          return;
        }
        const builtIndex = NodePath.join(classicDistDir, "index.html");
        if (NodeFS.existsSync(builtIndex)) {
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.end(NodeFS.readFileSync(builtIndex));
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), desktopFrontendPlugin(), classicDevFallbackPlugin()],
  define: {
    "import.meta.env.APP_VERSION": JSON.stringify("0.1.0-farm"),
  },
  resolve: {
    tsconfigPaths: true,
    dedupe: ["react", "react-dom"],
  },
  server: {
    host,
    port,
    strictPort: true,
    proxy: Object.fromEntries(
      DEV_PROXIED_PATH_PREFIXES.map((prefix) => [
        prefix,
        {
          target: devProxyTarget,
          changeOrigin: false,
          ...(prefix === "/ws" || prefix === "/api" ? { ws: true } : {}),
        },
      ]),
    ),
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    manifest: true,
    sourcemap: true,
  },
});
