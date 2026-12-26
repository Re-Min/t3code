# Soutii (`soutii.com`) Deployment Guide

Soutii ships in three complementary deployment modes — all land directly on the **2.5D Pixel-Art Manor (`/farm`)** with full T3 Code capabilities intact, bilingual EN/ZH UI, landscape mobile PWA support, and isolated runtime state (`~/.soutii`).

## Option 1: Self-Hosted Full-Stack VPS (`https://soutii.com`) — Recommended

Run the self-contained Soutii server + Manor web client on a Linux VPS so you can open `https://soutii.com` from any desktop or landscape mobile browser and tend live agents directly.

### 1. Obtain the server runtime

- **From GitHub Releases (easiest — zero host Node/npm needed):**
  Download the self-contained Linux x64 archive (`t3-<version>-linux-x64.tar.gz`) from `https://github.com/Re-Min/t3code/releases` and unpack it to `/opt/soutii`:
  ```bash
  sudo mkdir -p /opt/soutii
  sudo tar -xzf t3-<version>-linux-x64.tar.gz -C /opt/soutii --strip-components=1
  ```
- **Or build from source on the VPS (requires Node `^22.16 || ^23.11 || >=24.10` + `vp`):**
  ```bash
  T3CODE_WEB_SOURCEMAP=0 vp run --filter t3 build
  ```
  _(Note: `apps/server/dist/bin.mjs` imports external native packages like `node-pty` from the workspace `node_modules`; keep the repo/workspace `node_modules` alongside it, or package a self-contained archive with `node scripts/build-cli-archive.ts`.)_

### 2. Start the server and pair your browser

> Notice `--base-dir` points to `/home/soutii/.soutii` (NOT `/home/soutii/.soutii/userdata`, because the server automatically appends `/userdata`).
> Caddy v2 automatically forwards `Host`, `X-Forwarded-Proto`, `X-Forwarded-For`, and WebSocket upgrades, so the server derives `https://soutii.com` automatically without any extra URL flag.

```bash
export T3CODE_HOME="$HOME/.soutii"
/opt/soutii/t3 serve \
  --host 127.0.0.1 \
  --port 3773 \
  --base-dir "$HOME/.soutii" \
  --no-browser
```

Mint a browser pairing link against the running server:

```bash
/opt/soutii/t3 pair --base-dir "$HOME/.soutii"
```

Replace the printed `http://127.0.0.1:3773` origin with `https://soutii.com` (e.g. `https://soutii.com/pair#token=<token>`) and open it once in your browser — you will authenticate and land straight in `/farm`.

### 3. Reverse Proxy with Caddy (Automatic HTTPS + WebSockets)

Copy [`Caddyfile`](./Caddyfile) to `/etc/caddy/Caddyfile` and reload Caddy:

```bash
sudo systemctl reload caddy
```

### 4. Systemd Service

Copy [`soutii.service`](./soutii.service) to `/etc/systemd/system/soutii.service`, verify `User`, `Group`, `WorkingDirectory`, and `ExecStart`, then run:

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now soutii
```

---

## Option 2: Static Web Shell (`https://soutii.com` on Cloudflare Pages / Vercel)

Download `soutii-web-static-<version>.tar.gz` from GitHub Releases (or build locally with `T3CODE_WEB_SOURCEMAP=0 vp run --filter @t3tools/web build` and deploy `apps/web/dist`) with SPA fallback (`/* -> /index.html`).

- Visiting `https://soutii.com` before pairing any computer displays Soutii's connection & desktop download screen (`HostedEmptyState`).
- Once paired to a local or remote server, `/` redirects automatically to `/farm`.

---

## Option 3: Cross-Platform Desktop Installers (macOS / Windows / Linux)

- **Local macOS ARM64 DMG**:
  ```bash
  TMPDIR=/tmp T3CODE_WEB_SOURCEMAP=0 T3CODE_DESKTOP_UPDATE_REPOSITORY="Re-Min/t3code" \
    node scripts/build-desktop-artifact.ts --platform mac --target dmg --arch arm64 --verbose
  ```
- **All platforms (macOS arm64 + x64, Windows x64 NSIS, Linux x64 AppImage + `.deb`, plus Linux x64 self-contained VPS archive & static web archive)**:
  Trigger **Actions → Soutii Cross-Platform Release → Run workflow** on `Re-Min/t3code`, or push a release tag `v<semver>` (e.g. `v0.1.17`).
- **Complete Coexistence with Official T3 Code**:
  - Bundle ID / AppUserModelID: `com.soutii.manor` (dev: `com.soutii.manor.dev`)
  - Custom URL scheme: `soutii://` (dev: `soutii-dev://`)
  - Electron profile directory: `soutii` (never touches `t3code-v2`)
  - Backend recovery directory: `soutii-backend-recovery` (never touches `t3code-backend-recovery`)
  - Default data directory: `~/.soutii` (never locks `~/.t3`, while honoring `T3CODE_HOME` when explicitly set)
  - Update feed & download links: `Re-Min/t3code` (never pulls `pingdotgg/t3code` updates)
- **Unsigned macOS Note**: Until Apple Developer ID signing & notarization secrets are added to GitHub Actions, macOS Gatekeeper flags ad-hoc signed downloads. Right-click → Open or run `xattr -cr "/Applications/Soutii (Beta).app"` after dragging to `/Applications`.
