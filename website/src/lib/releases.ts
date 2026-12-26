export const REPO_SLUG = "Re-Min/soutii";
export const REPO_URL = `https://github.com/${REPO_SLUG}`;
export const RELEASES_URL = `${REPO_URL}/releases`;

export type DetectedPlatform =
  | "mac-arm64"
  | "mac-x64"
  | "win-x64"
  | "linux-appimage"
  | "android"
  | "ios"
  | "unknown";

export interface ReleaseAsset {
  name: string;
  browser_download_url: string;
  size: number;
}

export interface ReleaseInfo {
  tag_name: string;
  html_url: string;
  published_at: string;
  assets: ReleaseAsset[];
}

export function detectUserPlatform(): DetectedPlatform {
  if (typeof navigator === "undefined") return "unknown";
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return "ios";
  if (/android/.test(ua)) return "android";
  if (/windows/.test(ua)) return "win-x64";
  if (/linux/.test(ua)) return "linux-appimage";
  if (/macintosh|mac os x/.test(ua)) {
    // Most modern Apple Macs are Apple Silicon; user can still pick Intel in Download Tavern.
    return "mac-arm64";
  }
  return "unknown";
}

export function platformDisplayName(platform: DetectedPlatform, locale: "en" | "zh"): string {
  switch (platform) {
    case "mac-arm64":
      return locale === "zh" ? "macOS (Apple Silicon)" : "macOS (Apple Silicon)";
    case "mac-x64":
      return "macOS (Intel)";
    case "win-x64":
      return "Windows (x64)";
    case "linux-appimage":
      return "Linux (.AppImage)";
    case "android":
      return "Android (.apk)";
    case "ios":
      return locale === "zh" ? "iOS (掌上庄园)" : "iOS";
    default:
      return locale === "zh" ? "Soutii 全平台" : "Soutii";
  }
}

export function findReleaseAssetUrl(
  release: ReleaseInfo | null,
  matcher: RegExp,
  fallback = RELEASES_URL,
): string {
  if (!release?.assets?.length) return fallback;
  const hit = release.assets.find((a) => matcher.test(a.name));
  return hit ? hit.browser_download_url : release.html_url || fallback;
}

const CACHE_KEY = "soutii-latest-release-v1";

export async function fetchLatestSoutiiRelease(): Promise<ReleaseInfo | null> {
  try {
    const cached = sessionStorage.getItem(CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached) as { ts: number; data: ReleaseInfo | null };
      if (Date.now() - parsed.ts < 10 * 60 * 1000) {
        return parsed.data;
      }
    }
  } catch {
    // ignore storage errors
  }

  try {
    // Querying the ordered releases list returns 200 [] before the first tag is published (no noisy 404 in console).
    const res = await fetch(`https://api.github.com/repos/${REPO_SLUG}/releases?per_page=5`, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (!res.ok) {
      try {
        sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data: null }));
      } catch {}
      return null;
    }
    const list = (await res.json()) as (ReleaseInfo & { draft?: boolean })[];
    const data = Array.isArray(list) ? (list.find((r) => !r.draft) ?? null) : null;
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data }));
    } catch {}
    return data;
  } catch {
    return null;
  }
}
