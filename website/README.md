# Soutii Official Website (`soutii.com`)

Standalone 16-bit Pixel-Art Manor landing website for **Soutii**, built with the exact same `nb3` / Nano Banana 16-bit art pipeline, pixel-grid quantization, and Manor UI design language as the app.

## Highlights

- **Playable 2.5D Pixel-Art Manor Sandbox** right on the landing page — click live crop beds to approve commands, harvest ripe threads, revive wilted errors, plant new threads, or click any of the 4 Manor buildings (`Watermill`, `Post Office`, `Pier`, `Tool Shed`).
- **Live Daylight ↔ Twilight World Cycle** switching panoramic 16-bit pixel sky horizons, floating golden fireflies, interactive Manor lighting, and warm parchment/moss themes.
- **Full Bilingual Support (`English` default ↔ `简体中文`)** with one-click toggle and `?lang=zh` / `?lang=en` support.
- **OS-Aware Download Tavern** fetching the latest installers dynamically from `https://github.com/Re-Min/soutii/releases`.

## Local Development

```bash
cd website
npm install
npm run dev
```

Open `http://localhost:4180`.

## Production Static Build

```bash
cd website
npm run build
```

Deploy `website/dist/` anywhere:

- **Cloudflare Pages / Vercel**: Set Root Directory = `website`, Build Command = `npm run build`, Output Directory = `dist`, Custom Domain = `soutii.com`.
- **GitHub Pages**: Automatically built by [`.github/workflows/soutii-website.yml`](../.github/workflows/soutii-website.yml).
- **Self-Hosted Caddy**: Point `root * /var/www/soutii-site` and `file_server` to `website/dist/`.
