# Contributing to Soutii

Thank you for your interest in contributing to **Soutii** — the isometric 2.5D pixel-art Manor workspace for coding agents.

## Guiding Principles

1. **Every pixel serves real work.** Visual elements in the Manor (crops, greenhouses, buildings, helpers, minimap) must map directly to real agent orchestration state — never pure decoration without function.
2. **Full engine parity.** Soutii preserves the complete power of its underlying agent control plane (multi-provider orchestration, git worktrees, diffs, terminals, pull requests, workflows, MCP, remote access, and 11-language i18n).
3. **Cross-platform discipline.** Respect safe areas, coarse touch ergonomics, landscape mobile shells, and strict desktop/runtime isolation (`~/.soutii`, `com.soutii.manor`, `soutii://`).

## Local Development Setup

### Prerequisites

- Node.js `>= 24` (project pins Node 26 via `package.json`)
- Rust toolchain (only required when packaging native desktop builds)
- Xcode (macOS) for `mobile-shell/` iOS builds; JDK 21 + Android SDK for Android `.apk` builds

### Install & Run

```bash
# Install workspace dependencies
vp install

# Start web + server dev loop
vp run dev

# Build production web bundle + Soutii brand assets
T3CODE_WEB_SOURCEMAP=0 vp run --filter @t3tools/web build
node scripts/apply-web-brand-assets.ts production apps/web/dist
```

### Verification Before Opening a PR

```bash
# Run targeted unit tests
TMPDIR=/tmp vp test run apps/web/src/farm/ apps/web/src/lib/soutiiNativeMobile.test.ts

# Typecheck & lint
(cd apps/web && effect-tsgo vp check && npx gt generate --check)
(cd apps/server && effect-tsgo vp check)
```

If you add or change user-facing copy in `apps/web` or `apps/desktop`, synchronize the translation catalogs with `gt generate` and format the JSON files with `vp fmt`.

## Pull Request Guidelines

- Keep each PR focused on a single bug fix or well-scoped improvement.
- Use conventional commit titles (e.g., `fix(farm): ...`, `feat(mobile): ...`).
- Attach before/after screenshots for any UI or Manor canvas changes.

## Upstream Attribution & Trademarks

Soutii is an independent, unofficial fork built on the MIT-licensed source code of [T3 Code](https://github.com/pingdotgg/t3code) and is **not** affiliated with or endorsed by T3 Tools, Inc. Please keep all branding, icons, package identifiers, and copy strictly under **Soutii** (`com.soutii.manor` / `soutii.com`), and see [TRADEMARK.md](./TRADEMARK.md) and [LICENSE](./LICENSE) for full details.
