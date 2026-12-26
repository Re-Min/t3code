import { readPairingAppLink, resolveRemotePairingTarget } from "@t3tools/shared/remote";

export type NativeMobilePlatform = "ios" | "android" | "web";

export type NativeHapticKind = "selection" | "light" | "medium" | "success" | "warning" | "error";

interface CapacitorPluginListenerHandle {
  remove: () => Promise<void> | void;
}

interface CapacitorAppPlugin {
  getLaunchUrl?: () => Promise<{ url?: string } | undefined>;
  addListener?: (
    eventName: "appUrlOpen" | "backButton",
    listenerFunc: (event: { url?: string; canGoBack?: boolean }) => void,
  ) => Promise<CapacitorPluginListenerHandle> | CapacitorPluginListenerHandle;
  minimizeApp?: () => Promise<void>;
}

interface CapacitorHapticsPlugin {
  selectionStart?: () => Promise<void>;
  selectionChanged?: () => Promise<void>;
  selectionEnd?: () => Promise<void>;
  impact?: (options: { style: "LIGHT" | "MEDIUM" | "HEAVY" }) => Promise<void>;
  notification?: (options: { type: "SUCCESS" | "WARNING" | "ERROR" }) => Promise<void>;
}

interface CapacitorStatusBarPlugin {
  setStyle?: (options: { style: "DARK" | "LIGHT" | "DEFAULT" }) => Promise<void>;
  setBackgroundColor?: (options: { color: string }) => Promise<void>;
  setOverlaysWebView?: (options: { overlay: boolean }) => Promise<void>;
}

interface CapacitorSplashScreenPlugin {
  hide?: (options?: { fadeOutDuration?: number }) => Promise<void>;
}

interface CapacitorLocalNotificationsPlugin {
  checkPermissions?: () => Promise<{ display?: string }>;
  requestPermissions?: () => Promise<{ display?: string }>;
  schedule?: (options: {
    notifications: ReadonlyArray<{
      id: number;
      title: string;
      body: string;
      extra?: Record<string, string>;
    }>;
  }) => Promise<void>;
}

export interface CapacitorGlobalBridge {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: {
    App?: CapacitorAppPlugin;
    Haptics?: CapacitorHapticsPlugin;
    StatusBar?: CapacitorStatusBarPlugin;
    SplashScreen?: CapacitorSplashScreenPlugin;
    LocalNotifications?: CapacitorLocalNotificationsPlugin;
  };
}

declare global {
  interface Window {
    Capacitor?: CapacitorGlobalBridge;
  }
}

const TRUSTED_DEEP_LINK_SCHEMES = new Set(["soutii:", "soutii-dev:", "t3code:", "t3code-dev:"]);
const TRUSTED_UNIVERSAL_HOSTS = new Set(["soutii.com", "www.soutii.com"]);
const HANDLED_LAUNCH_URLS_STORAGE_KEY = "soutii:handled-launch-urls:v1";
const NOTIFICATION_PERMISSION_ASKED_KEY = "soutii:native-notif-asked:v1";

const handledLaunchUrls = new Set<string>();
const backButtonHandlers: Array<() => boolean> = [];
let notificationPermissionInFlight: Promise<boolean> | null = null;
let lastStatusBarSignature: string | null = null;

function getCapacitorBridge(): CapacitorGlobalBridge | null {
  if (typeof window === "undefined") return null;
  return window.Capacitor ?? null;
}

function readHandledLaunchUrls(): Set<string> {
  const result = new Set(handledLaunchUrls);
  try {
    const raw = window.sessionStorage?.getItem(HANDLED_LAUNCH_URLS_STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (typeof item === "string") result.add(item);
        }
      }
    }
  } catch {}
  return result;
}

function markLaunchUrlHandled(url: string): void {
  handledLaunchUrls.add(url);
  try {
    const merged = [...readHandledLaunchUrls()].slice(-16);
    window.sessionStorage?.setItem(HANDLED_LAUNCH_URLS_STORAGE_KEY, JSON.stringify(merged));
  } catch {}
}

export function isCapacitorNative(): boolean {
  const cap = getCapacitorBridge();
  if (!cap) return false;
  try {
    if (typeof cap.isNativePlatform === "function") {
      return cap.isNativePlatform() === true;
    }
    const platform = typeof cap.getPlatform === "function" ? cap.getPlatform() : "web";
    return platform === "ios" || platform === "android";
  } catch {
    return false;
  }
}

export function getCapacitorPlatform(): NativeMobilePlatform {
  if (!isCapacitorNative()) return "web";
  try {
    const platform = getCapacitorBridge()?.getPlatform?.();
    if (platform === "ios" || platform === "android") return platform;
  } catch {}
  return "web";
}

function isSafeInternalPath(path: string): boolean {
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\")) {
    return false;
  }
  const segments = path.split("/");
  return !segments.some((segment) => segment === "..");
}

export function isPairingDeepLinkPath(targetPath: string): boolean {
  return /^\/pair(?:[?#]|$)/.test(targetPath);
}

/**
 * Normalizes a native deep link (`soutii://pair?...`, `t3code://pair?pairingUrl=...`,
 * `soutii://farm`, `https://soutii.com/pair?...`) into a safe internal SPA path with query & hash
 * intact, or returns null for untrusted origins or protocol-relative paths.
 */
export function parseNativeDeepLinkTarget(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  // Unwrap CLI-emitted `t3code://pair?pairingUrl=...` / `soutii://pair?pairingUrl=...` app links.
  const wrappedPairingUrl = readPairingAppLink(trimmed);
  if (wrappedPairingUrl) {
    try {
      const resolved = resolveRemotePairingTarget({ pairingUrl: wrappedPairingUrl });
      const hostOrigin = resolved.httpBaseUrl.replace(/\/+$/, "");
      const params = new URLSearchParams([["host", hostOrigin]]);
      return `/pair?${params.toString()}#token=${encodeURIComponent(resolved.credential)}`;
    } catch {
      return null;
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  // Reject raw `..` traversal or backslashes before WHATWG URL dot-segment normalization hides them.
  const beforeQuery = trimmed.split(/[?#]/, 1)[0] ?? "";
  if (beforeQuery.includes("\\") || /(?:^|\/)\.\.(?:\/|$)/.test(beforeQuery)) {
    return null;
  }

  if (parsed.username || parsed.password) {
    return null;
  }

  const protocol = parsed.protocol.toLowerCase();
  if (TRUSTED_DEEP_LINK_SCHEMES.has(protocol)) {
    if (parsed.port) return null;
    const hostSegment = parsed.hostname.trim();
    if (hostSegment === "." || hostSegment === "..") return null;
    const rawPath = parsed.pathname === "/" ? "" : parsed.pathname;
    if (rawPath.includes("\\")) return null;
    const normalizedPath = hostSegment
      ? `/${hostSegment}${rawPath}`
      : rawPath.length > 0
        ? rawPath
        : "/";
    if (!isSafeInternalPath(normalizedPath)) return null;
    return `${normalizedPath}${parsed.search}${parsed.hash}`;
  }

  if (
    protocol === "https:" &&
    parsed.port === "" &&
    TRUSTED_UNIVERSAL_HOSTS.has(parsed.hostname.toLowerCase())
  ) {
    const normalizedPath = parsed.pathname || "/";
    if (!isSafeInternalPath(normalizedPath)) return null;
    return `${normalizedPath}${parsed.search}${parsed.hash}`;
  }

  return null;
}

export function triggerNativeHaptic(kind: NativeHapticKind): void {
  if (!isCapacitorNative()) return;
  const haptics = getCapacitorBridge()?.Plugins?.Haptics;
  if (!haptics) return;
  try {
    if (kind === "selection") {
      // iOS HapticsPlugin requires selectionStart() to instantiate UISelectionFeedbackGenerator.
      if (typeof haptics.selectionStart === "function") {
        void haptics
          .selectionStart()
          .then(() => haptics.selectionChanged?.())
          .then(() => haptics.selectionEnd?.())
          .catch(() => {});
      } else {
        void haptics.selectionChanged?.().catch(() => {});
      }
    } else if (kind === "light") {
      void haptics.impact?.({ style: "LIGHT" }).catch(() => {});
    } else if (kind === "medium") {
      void haptics.impact?.({ style: "MEDIUM" }).catch(() => {});
    } else if (kind === "success") {
      void haptics.notification?.({ type: "SUCCESS" }).catch(() => {});
    } else if (kind === "warning") {
      void haptics.notification?.({ type: "WARNING" }).catch(() => {});
    } else {
      void haptics.notification?.({ type: "ERROR" }).catch(() => {});
    }
  } catch {}
}

function readMetaThemeColor(): string | null {
  if (typeof document === "undefined") return null;
  const content = document
    .querySelector('meta[name="theme-color"]')
    ?.getAttribute("content")
    ?.trim();
  if (content && /^#[0-9a-fA-F]{6}$/.test(content)) {
    return content;
  }
  return null;
}

export function syncNativeStatusBar(isDark: boolean): void {
  if (!isCapacitorNative()) return;
  const statusBar = getCapacitorBridge()?.Plugins?.StatusBar;
  if (!statusBar) return;
  const platform = getCapacitorPlatform();
  const color = readMetaThemeColor() ?? (isDark ? "#212822" : "#EFEAE0");
  const signature = `${platform}:${isDark ? "dark" : "light"}:${color}`;
  if (lastStatusBarSignature === signature) return;
  lastStatusBarSignature = signature;
  try {
    // Capacitor StatusBar style: "DARK" = light text on dark bg; "LIGHT" = dark text on light bg.
    void statusBar.setStyle?.({ style: isDark ? "DARK" : "LIGHT" }).catch(() => {});
    void statusBar.setOverlaysWebView?.({ overlay: true }).catch(() => {});
    if (platform === "android") {
      void statusBar.setBackgroundColor?.({ color }).catch(() => {});
    }
  } catch {}
}

export function hideNativeSplashScreen(): void {
  if (!isCapacitorNative()) return;
  const splash = getCapacitorBridge()?.Plugins?.SplashScreen;
  if (!splash) return;
  try {
    void splash.hide?.({ fadeOutDuration: 180 }).catch(() => {});
  } catch {}
}

export function minimizeNativeApp(): void {
  if (!isCapacitorNative()) return;
  const app = getCapacitorBridge()?.Plugins?.App;
  if (!app?.minimizeApp) return;
  try {
    void app.minimizeApp().catch(() => {});
  } catch {}
}

export function hashNotificationId(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i += 1) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  // Keep strictly inside positive 31-bit signed int range required by Android NotificationManager.
  const positive = hash & 0x7fffffff;
  return positive === 0 ? 1 : positive;
}

function wasNotificationPermissionAsked(): boolean {
  try {
    return window.sessionStorage?.getItem(NOTIFICATION_PERMISSION_ASKED_KEY) === "1";
  } catch {
    return false;
  }
}

function markNotificationPermissionAsked(): void {
  try {
    window.sessionStorage?.setItem(NOTIFICATION_PERMISSION_ASKED_KEY, "1");
  } catch {}
}

export async function requestNativeNotificationPermissionOnce(): Promise<boolean> {
  if (!isCapacitorNative()) return false;
  const localNotifications = getCapacitorBridge()?.Plugins?.LocalNotifications;
  if (!localNotifications) return false;
  if (notificationPermissionInFlight) {
    return notificationPermissionInFlight;
  }
  notificationPermissionInFlight = (async () => {
    try {
      const current = await localNotifications.checkPermissions?.();
      if (current?.display === "granted") return true;
      if (current?.display === "denied" || wasNotificationPermissionAsked()) {
        return false;
      }
      markNotificationPermissionAsked();
      const requested = await localNotifications.requestPermissions?.();
      return requested?.display === "granted";
    } catch {
      return false;
    } finally {
      notificationPermissionInFlight = null;
    }
  })();
  return notificationPermissionInFlight;
}

export async function notifyNativeAgentEvent(input: {
  readonly id: string;
  readonly title: string;
  readonly body: string;
}): Promise<void> {
  if (!isCapacitorNative()) return;
  const localNotifications = getCapacitorBridge()?.Plugins?.LocalNotifications;
  if (!localNotifications?.schedule) return;
  try {
    const perms = await localNotifications.checkPermissions?.();
    if (perms?.display !== "granted") return;
    await localNotifications.schedule({
      notifications: [
        {
          id: hashNotificationId(input.id),
          title: input.title,
          body: input.body,
        },
      ],
    });
  } catch {}
}

export function registerNativeBackHandler(handler: () => boolean): () => void {
  backButtonHandlers.push(handler);
  return () => {
    const index = backButtonHandlers.lastIndexOf(handler);
    if (index >= 0) {
      backButtonHandlers.splice(index, 1);
    }
  };
}

export function dispatchNativeBackButton(
  canGoBack: boolean,
  onFallbackBack: (canGoBack: boolean) => void,
): void {
  for (let i = backButtonHandlers.length - 1; i >= 0; i -= 1) {
    const handler = backButtonHandlers[i];
    if (handler && handler()) {
      return;
    }
  }
  onFallbackBack(canGoBack);
}

export function installNativeMobileLifecycle(options: {
  readonly onDeepLink: (targetPath: string) => void;
  readonly onFallbackBack: (canGoBack: boolean) => void;
}): () => void {
  if (!isCapacitorNative()) return () => {};
  const appPlugin = getCapacitorBridge()?.Plugins?.App;
  if (!appPlugin) return () => {};

  let disposed = false;
  const handles: Array<CapacitorPluginListenerHandle> = [];

  const handleRawUrl = (rawUrl: string | undefined) => {
    if (!rawUrl || disposed) return;
    const target = parseNativeDeepLinkTarget(rawUrl);
    if (!target) return;
    options.onDeepLink(target);
  };

  if (typeof appPlugin.getLaunchUrl === "function") {
    void appPlugin
      .getLaunchUrl()
      .then((result) => {
        const launchUrl = result?.url?.trim();
        if (!launchUrl || readHandledLaunchUrls().has(launchUrl)) return;
        markLaunchUrlHandled(launchUrl);
        handleRawUrl(launchUrl);
      })
      .catch(() => {});
  }

  const registerListener = (
    eventName: "appUrlOpen" | "backButton",
    listener: (event: { url?: string; canGoBack?: boolean }) => void,
  ) => {
    if (typeof appPlugin.addListener !== "function") return;
    try {
      const maybePromise = appPlugin.addListener(eventName, listener);
      void Promise.resolve(maybePromise)
        .then((handle) => {
          if (disposed) {
            void Promise.resolve(handle?.remove?.()).catch(() => {});
            return;
          }
          if (handle) handles.push(handle);
        })
        .catch(() => {});
    } catch {}
  };

  registerListener("appUrlOpen", (event) => handleRawUrl(event.url));
  registerListener("backButton", (event) =>
    dispatchNativeBackButton(Boolean(event.canGoBack), options.onFallbackBack),
  );

  return () => {
    disposed = true;
    for (const handle of handles) {
      try {
        void Promise.resolve(handle.remove()).catch(() => {});
      } catch {}
    }
    handles.length = 0;
  };
}

export function resetNativeMobileTestState(): void {
  handledLaunchUrls.clear();
  backButtonHandlers.length = 0;
  notificationPermissionInFlight = null;
  lastStatusBarSignature = null;
}
