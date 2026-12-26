<p align="center">
  <a href="https://soutii.com">
    <img src="./.github/readme/soutii-logo.png" width="128" height="128" alt="Soutii pixel-art crest" />
  </a>
</p>

<h1 align="center">
  <a href="https://soutii.com">
    <img src="./.github/readme/soutii-wordmark.png" width="255" height="100" alt="Soutii" />
  </a>
</h1>

<p align="center">
  <strong>Control your coding agents inside a living 2.5D pixel-art manor.</strong><br />
  Multi-agent orchestration for Claude Code, Codex, OpenCode &amp; ACP — across macOS, Windows, Linux, Web, iOS, and Android.
</p>

<p align="center">
  <strong>English</strong> · <a href="./README.zh-CN.md">简体中文</a>
</p>

<p align="center">
  <a href="https://github.com/Re-Min/soutii/releases"><strong>Releases</strong></a> ·
  <a href="https://soutii.com">Website</a> ·
  <a href="./mobile-shell/README.md">iOS &amp; Android</a> ·
  <a href="./deploy/soutii/README.md">Self-Host VPS</a> ·
  <a href="./docs/README.md">Docs</a> ·
  <a href="./CONTRIBUTING.md">Contributing</a>
</p>

<p align="center">
  <a href="https://github.com/Re-Min/soutii/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-2B3D2F?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/desktop-macOS%20%C2%B7%20Windows%20%C2%B7%20Linux-7B5434?style=flat-square" alt="Desktop Platforms" />
  <img src="https://img.shields.io/badge/mobile-iOS%20%C2%B7%20Android%20APK-3B5873?style=flat-square" alt="Mobile Platforms" />
  <img src="https://img.shields.io/badge/i18n-11%20languages-5D7A52?style=flat-square" alt="11 Languages" />
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/readme/manor-twilight.png" />
    <source media="(prefers-color-scheme: light)" srcset="./.github/readme/manor-daylight.png" />
    <img src="./.github/readme/manor-daylight.png" width="100%" alt="Soutii 2.5D Pixel-Art Manor managing live coding agent threads" />
  </picture>
</p>

> **Every bed is a live thread. Every building is a real subsystem.**
> Managing 10–30 parallel coding-agent sessions in a flat list turns into notification fatigue. **Soutii** turns your active workspace into a calm, high-density **2:1 isometric 16-bit pixel-art Manor** where you can read urgency, git worktrees, approvals, PR checks, and remote machines at a single glance — while preserving **100% of the underlying orchestration engine** (git diffs, terminals, checkpoints, model handoffs, subagents, MCP, and workflows).

---

## Visual Tour

### Daylight & Twilight Manor

Soutii ships with a custom parchment **Manor** theme (auto-following system Light / Dark mode) alongside 6 built-in palettes and full 11-language localization including Simplified Chinese (`简体中文`).

<table>
  <tr>
    <td width="50%">
      <img src="./.github/readme/manor-daylight.png" alt="Soutii Daylight Manor with Plot Inspector" />
      <p align="center"><sub><strong>Daylight Mode</strong> · Inline approval actions, git status &amp; quick reply</sub></p>
    </td>
    <td width="50%">
      <img src="./.github/readme/manor-twilight.png" alt="Soutii Twilight Manor at dusk" />
      <p align="center"><sub><strong>Twilight Mode</strong> · Glowing cottages, fireflies &amp; high-contrast plaques</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./.github/readme/manor-zh-light.png" alt="Soutii Simplified Chinese Manor" />
      <p align="center"><sub><strong>Full Chinese Localization (简体中文)</strong> · Synced across all 11 i18n catalogs</sub></p>
    </td>
    <td width="50%">
      <img src="./.github/readme/manor-zh-guide.png" alt="Soutii Manor Field Guide" />
      <p align="center"><sub><strong>Interactive Field Guide (<code>?</code>)</strong> · Instant legend for plots &amp; landmarks</sub></p>
    </td>
  </tr>
</table>

### Native iOS & Android Landscape App (`mobile-shell/`)

Built with **Capacitor 9** (pure Swift Package Manager on iOS — zero CocoaPods; Gradle 9 on Android) and locked natively to **landscape orientation**, embedding the full 2.5D Manor canvas with Dynamic Island / safe-area docking, tactile haptics, background local notifications, and `soutii://` / `t3code://` deep-link pairing.

<p align="center">
  <img src="./.github/readme/mobile-showcase.png" width="100%" alt="Soutii running natively on iPhone 17 in locked landscape Daylight and Twilight modes" />
</p>

---

## How the Manor Maps to Real Work

Nothing in Soutii Manor is decorative filler — every visual element reflects live state from the orchestration engine:

| Manor Element               | Real Engineering Meaning                                        | Direct Actions                                                            |
| --------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------- |
| **Sunflowers + `!` Beacon** | Thread blocked on **Approval**, **Input**, or **Guest Request** | Approve / Decline or reply directly in Plot Inspector (`N` jumps to next) |
| **Lush Sprouts & Sparkles** | Agent actively **Working** or **Preparing** a git worktree      | Inspect running terminals, local servers, or subagent progress            |
| **Golden Harvest Crops**    | **Ready (Unseen)** — completed turn awaiting your review        | Open diff, inspect changes, or settle & harvest into crates               |
| **Glass Greenhouse**        | **Pinned** priority thread or **Plan** awaiting review          | Always surfaced at the front of the courtyard                             |
| **Timber Worktree Frame**   | Isolated **Git Worktree** branch                                | Jump straight into Diff, Terminal, or Editor                              |
| **Insulated Cold Frame**    | **Snoozed** thread with auto-wake timer                         | Toggle visibility on HUD; wakes automatically when due                    |
| **Watermill**               | **Workflows** & **Scheduled Tasks**                             | Inspect active runs, cron schedules, and automation telemetry             |
| **Canal Pier & Lighthouse** | **Environments** (Local, LAN, Tailscale, Remote)                | Filter courtyard by machine or pair a new computer                        |
| **Post Office & Mailbox**   | **Pull Requests**, CI checks & guest messages                   | Track failing/approved PRs and jump directly to PR threads                |
| **Tool Shed & Chimney**     | **Settings**, Providers, MCP health & host CPU/RAM pressure     | Check provider auth, MCP failures, and system pressure                    |

### Key Capabilities

- **Bring your own subscriptions.** Drives Claude Code, Codex, OpenCode, Antigravity, Kiro, and any [ACP](./docs/user/providers-acp.md) agent already installed on your machine.
- **High-density 30-plot courtyard.** Auto-switches between **Projects** and **Threads** granularity, with real-time search (`/`), status filter chips, multi-select batch actions (`Settle`, `Snooze`, `Pin`, `Archive`), and an interactive Minimap.
- **Context & memory continuity.** Preserves background pre-compaction, idle compaction, portable cross-model handoffs, checkpoint rollbacks, and full-text cross-thread search.
- **Zero-compromise T3 core.** Click any plot or press `Enter` to drop straight into the full thread view (diffs, integrated terminals, file previews, browser preview, PR guides, and MCP tools).
- **Clean runtime isolation.** Uses its own data directory (`~/.soutii`), bundle ID (`com.soutii.manor`), protocol scheme (`soutii://`), and update feed (`Re-Min/soutii`) — safe to run side-by-side with upstream T3 Code.

---

## Architecture

```mermaid
flowchart LR
  subgraph Agents["Local or Remote Coding Agents"]
    CC["Claude Code"]
    CX["Codex CLI"]
    ACP["OpenCode / ACP / MCP"]
  end

  subgraph Core["Soutii Server (apps/server · SQLite + Effect)"]
    ORCH["Orchestration v2 & Projections"]
    AUTH["DPoP / Pairing & CORS"]
    GIT["Git Worktrees, Diffs & Terminals"]
  end

  subgraph Clients["Multi-Platform Clients (2.5D Pixel Manor + Full T3 UI)"]
    DESK["Desktop App (Electron · macOS / Win / Linux)"]
    WEB["Hosted Web (soutii.com · PWA)"]
    MOB["Native Mobile (Capacitor 9 · iOS & Android APK)"]
  end

  Agents <--> ORCH
  ORCH <--> GIT
  ORCH <--> AUTH
  AUTH <--> DESK
  AUTH <--> WEB
  AUTH <--> MOB
```

---

## Quick Start

### 1. Desktop App (macOS, Windows, Linux)

Download ready-to-run installers (`.dmg`, `.exe`, `.AppImage`, `.deb`, Android `.apk`, unsigned iOS `.ipa`, and VPS archive) directly from **[GitHub Releases (`v0.1.17-beta.1`)](https://github.com/Re-Min/soutii/releases/tag/v0.1.17-beta.1)** or **[soutii.com/#download](https://soutii.com/#download)**, or build locally from source:

```bash
git clone https://github.com/Re-Min/soutii.git
cd soutii
vp install
vp run dev
```

To build a local macOS `.dmg` installer:

```bash
TMPDIR=/tmp T3CODE_WEB_SOURCEMAP=0 T3CODE_DESKTOP_UPDATE_REPOSITORY="Re-Min/soutii" \
  node scripts/build-desktop-artifact.ts --platform mac --target dmg --arch arm64
```

### 2. Native Mobile App (iOS & Android)

See [mobile-shell/README.md](./mobile-shell/README.md) for complete instructions.

```bash
# Build production web assets & sync into native iOS + Android projects
T3CODE_WEB_SOURCEMAP=0 vp run --filter @t3tools/web build
node scripts/apply-web-brand-assets.ts production apps/web/dist
cd mobile-shell && npm install && npm run sync:all

# Open in Xcode (zero CocoaPods, runs on iPhone Simulator or your own iPhone)
npm run ios:open

# Or assemble Android APK (requires JDK 21 + Android SDK)
cd android && ./gradlew assembleRelease
```

### 3. Official Website (`soutii.com`) & Self-Host on Your Own Domain / VPS

- **16-Bit Gamified Website**: A standalone static site matching Soutii's exact pixel-art pipeline — with a playable 2.5D Manor demo, Daylight/Twilight sky cycle, bilingual EN/ZH UI, and OS-aware downloads — lives in [website/README.md](./website/README.md).
- **Self-Host VPS**: A ready-to-deploy systemd + Caddy reverse-proxy + static web bundle kit lives in [deploy/soutii/README.md](./deploy/soutii/README.md).

---

## Runtime & Isolation Profile

| Setting                    | Soutii Value                                                  |
| -------------------------- | ------------------------------------------------------------- |
| App Name                   | `Soutii`                                                      |
| Bundle / App ID            | `com.soutii.manor`                                            |
| Deep Link Scheme           | `soutii://` (also accepts CLI `t3code://pair?pairingUrl=...`) |
| Default Data Dir           | `~/.soutii`                                                   |
| Desktop Releases & Updates | `Re-Min/soutii`                                               |
| Hosted Web Domain          | `https://soutii.com`                                          |

---

## Credits, License & Trademarks

- **Source Code License**: [MIT License](./LICENSE).
- **Upstream Attribution & Trademark Notice**: **Soutii** is an **independent, unofficial fork** built on the MIT-licensed source code of [T3 Code](https://github.com/pingdotgg/t3code) by T3 Tools, Inc. Soutii is **not affiliated with, endorsed by, or sponsored by T3 Tools, Inc.** All Soutii branding, icons, wordmarks, package identifiers, and Manor assets are independent; see [TRADEMARK.md](./TRADEMARK.md).
- **Pixel-Art Manor Assets & Pipeline**: Isometric 2:1 pixel-art scene & helper architecture adapted from [cayden970207/nb3-pixel-scene-craft](https://github.com/cayden970207/nb3-pixel-scene-craft) and [nb3-pixel-character-craft](https://github.com/cayden970207/nb3-pixel-character-craft) (CC0 sample assets / MIT pipeline).
