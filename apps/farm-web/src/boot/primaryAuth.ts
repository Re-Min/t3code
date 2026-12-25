import { getPairingTokenFromUrl, stripPairingTokenFromUrl } from "@t3tools/shared/remote";
import {
  isDesktopEnvironment,
  readDesktopBootstraps,
  readDesktopPrimaryBearerToken,
} from "./desktopBridge";

export type AuthGateStatus =
  | { readonly status: "checking" }
  | { readonly status: "authenticated" }
  | { readonly status: "pairing-required"; readonly error?: string };

export interface PrimaryEndpoints {
  readonly httpBaseUrl: string;
  readonly wsBaseUrl: string;
}

export function resolvePrimaryEndpoints(): PrimaryEndpoints | null {
  if (typeof window === "undefined") {
    return null;
  }
  const desktopPrimary = readDesktopBootstraps().primary;
  if (desktopPrimary?.httpBaseUrl && desktopPrimary.wsBaseUrl) {
    return {
      httpBaseUrl: desktopPrimary.httpBaseUrl,
      wsBaseUrl: desktopPrimary.wsBaseUrl,
    };
  }
  const envHttp = (import.meta.env.VITE_HTTP_URL as string | undefined)?.trim();
  const envWs = (import.meta.env.VITE_WS_URL as string | undefined)?.trim();
  if (envHttp && envWs) {
    return { httpBaseUrl: envHttp, wsBaseUrl: envWs };
  }
  if (window.location.origin.startsWith("http")) {
    const origin = window.location.origin;
    const wsOrigin = origin.replace(/^http/, "ws");
    return { httpBaseUrl: origin, wsBaseUrl: wsOrigin };
  }
  return null;
}

export function isSameOriginBrowser(): boolean {
  if (typeof window === "undefined" || isDesktopEnvironment()) {
    return false;
  }
  const ep = resolvePrimaryEndpoints();
  if (!ep || !window.location.origin.startsWith("http")) {
    return false;
  }
  return new URL(ep.httpBaseUrl).origin === window.location.origin;
}

async function fetchSessionState(httpBaseUrl: string, bearer: string | null): Promise<boolean> {
  const headers: Record<string, string> = {};
  if (bearer) {
    headers.Authorization = `Bearer ${bearer}`;
  }
  const res = await fetch(`${httpBaseUrl.replace(/\/$/, "")}/api/auth/session`, {
    method: "GET",
    headers,
    credentials: bearer ? "omit" : "include",
    cache: "no-store",
  });
  if (!res.ok) return false;
  const body = (await res.json()) as { authenticated?: boolean };
  return body.authenticated === true;
}

export async function redeemPairingToken(token: string): Promise<{ ok: boolean; error?: string }> {
  const ep = resolvePrimaryEndpoints();
  if (!ep) {
    return { ok: false, error: "无法定位本地 T3 服务地址。" };
  }
  const trimmed = token.trim();
  if (!trimmed) {
    return { ok: false, error: "请输入配对令牌（Pairing Token）。" };
  }
  const res = await fetch(`${ep.httpBaseUrl.replace(/\/$/, "")}/api/auth/browser-session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ credential: trimmed }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    return {
      ok: false,
      error:
        res.status === 401 || res.status === 403
          ? "配对令牌无效或已过期。"
          : `配对失败 (${res.status}): ${text}`,
    };
  }
  // Confirm cookie settled
  const ok = await fetchSessionState(ep.httpBaseUrl, null);
  return ok ? { ok: true } : { ok: false, error: "会话 Cookie 未生效，请确认同源访问。" };
}

export async function resolveInitialAuthGate(): Promise<AuthGateStatus> {
  const ep = resolvePrimaryEndpoints();
  if (!ep) {
    return { status: "pairing-required", error: "未检测到运行中的 T3 后端地址。" };
  }
  if (isDesktopEnvironment()) {
    try {
      const bearer = await readDesktopPrimaryBearerToken();
      if (bearer) {
        return { status: "authenticated" };
      }
    } catch (error) {
      return {
        status: "pairing-required",
        error: `桌面端免配对认证获取失败：${String(error)}`,
      };
    }
  }
  // Check URL ?token=...
  const urlToken =
    typeof window !== "undefined" ? getPairingTokenFromUrl(new URL(window.location.href)) : null;
  if (urlToken) {
    const cleaned = stripPairingTokenFromUrl(new URL(window.location.href));
    window.history.replaceState(null, "", cleaned.toString());
    const result = await redeemPairingToken(urlToken);
    if (result.ok) {
      return { status: "authenticated" };
    }
    return result.error !== undefined
      ? { status: "pairing-required", error: result.error }
      : { status: "pairing-required" };
  }
  try {
    const authenticated = await fetchSessionState(ep.httpBaseUrl, null);
    return authenticated ? { status: "authenticated" } : { status: "pairing-required" };
  } catch (error) {
    return {
      status: "pairing-required",
      error: `连接 T3 后端失败 (${ep.httpBaseUrl})：${String(error)}`,
    };
  }
}
