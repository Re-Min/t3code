#!/usr/bin/env node
/**
 * Copies the built Soutii web frontend (`apps/web/dist`) into `mobile-shell/www`,
 * omitting `.map` sourcemaps, `.vite`, and host-only `.well-known` metadata.
 */
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

const here = NodePath.dirname(NodeURL.fileURLToPath(import.meta.url));
const shellRoot = NodePath.resolve(here, "..");
const repoRoot = NodePath.resolve(shellRoot, "..");
const webDist = NodePath.join(repoRoot, "apps/web/dist");
const wwwDir = NodePath.join(shellRoot, "www");

if (!NodeFS.existsSync(NodePath.join(webDist, "index.html"))) {
  console.error(
    `[soutii-mobile] Missing ${webDist}/index.html. Run 'T3CODE_WEB_SOURCEMAP=0 vp run --filter @t3tools/web build' first.`,
  );
  process.exit(1);
}

NodeFS.rmSync(wwwDir, { recursive: true, force: true });
NodeFS.mkdirSync(wwwDir, { recursive: true });

let fileCount = 0;
let totalBytes = 0;

function copyTree(src, dst) {
  for (const entry of NodeFS.readdirSync(src, { withFileTypes: true })) {
    const srcPath = NodePath.join(src, entry.name);
    const dstPath = NodePath.join(dst, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === ".vite" || entry.name === ".well-known") continue;
      NodeFS.mkdirSync(dstPath, { recursive: true });
      copyTree(srcPath, dstPath);
    } else if (entry.isFile()) {
      if (entry.name.endsWith(".map")) continue;
      NodeFS.copyFileSync(srcPath, dstPath);
      fileCount += 1;
      totalBytes += NodeFS.statSync(dstPath).size;
    }
  }
}

copyTree(webDist, wwwDir);
const mb = (totalBytes / (1024 * 1024)).toFixed(1);
console.log(`[soutii-mobile] Synced ${fileCount} files (${mb} MiB) into ${wwwDir}`);
