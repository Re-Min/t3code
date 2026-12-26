import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import {
  dispatchNativeBackButton,
  getCapacitorPlatform,
  hashNotificationId,
  installNativeMobileLifecycle,
  isCapacitorNative,
  isPairingDeepLinkPath,
  notifyNativeAgentEvent,
  parseNativeDeepLinkTarget,
  registerNativeBackHandler,
  requestNativeNotificationPermissionOnce,
  resetNativeMobileTestState,
  syncNativeStatusBar,
  triggerNativeHaptic,
} from "./soutiiNativeMobile";

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    clear: () => {
      map.clear();
    },
  };
}

function stubCapacitor(capacitor?: Window["Capacitor"], sessionStorage = createMemoryStorage()) {
  vi.stubGlobal("window", {
    location: { href: "capacitor://localhost/", origin: "capacitor://localhost" },
    sessionStorage,
    ...(capacitor ? { Capacitor: capacitor } : {}),
  });
  return sessionStorage;
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetNativeMobileTestState();
});

describe("soutiiNativeMobile", () => {
  it("reports non-native web when Capacitor bridge is absent", () => {
    expect(isCapacitorNative()).toBe(false);
    expect(getCapacitorPlatform()).toBe("web");
  });

  it("detects native iOS and Android Capacitor runtimes", () => {
    stubCapacitor({
      isNativePlatform: () => true,
      getPlatform: () => "ios",
    });
    expect(isCapacitorNative()).toBe(true);
    expect(getCapacitorPlatform()).toBe("ios");

    stubCapacitor({
      isNativePlatform: () => true,
      getPlatform: () => "android",
    });
    expect(getCapacitorPlatform()).toBe("android");
  });

  it("parses trusted deep links and rejects protocol-relative or untrusted URLs", () => {
    expect(
      parseNativeDeepLinkTarget("soutii://pair?host=100.64.1.2:3773&token=ABCD1234&label=Mac"),
    ).toBe("/pair?host=100.64.1.2:3773&token=ABCD1234&label=Mac");
    expect(parseNativeDeepLinkTarget("soutii://pair?host=127.0.0.1:4496#token=HASH999")).toBe(
      "/pair?host=127.0.0.1:4496#token=HASH999",
    );
    expect(parseNativeDeepLinkTarget("soutii-dev://settings/connections")).toBe(
      "/settings/connections",
    );
    expect(parseNativeDeepLinkTarget("soutii://farm")).toBe("/farm");
    expect(parseNativeDeepLinkTarget("https://soutii.com/pair?host=a.ts.net&token=XYZ")).toBe(
      "/pair?host=a.ts.net&token=XYZ",
    );
    expect(
      parseNativeDeepLinkTarget(
        `t3code://pair?pairingUrl=${encodeURIComponent("http://192.168.1.50:3773/pair#token=CLI999")}`,
      ),
    ).toBe("/pair?host=http%3A%2F%2F192.168.1.50%3A3773#token=CLI999");
    expect(
      parseNativeDeepLinkTarget(
        `soutii://pair?pairingUrl=${encodeURIComponent("https://box.ts.net/pair#token=TAIL88")}`,
      ),
    ).toBe("/pair?host=https%3A%2F%2Fbox.ts.net#token=TAIL88");

    // Security rejections: protocol-relative, backslash, traversal, plaintext http, non-default port, userinfo
    expect(parseNativeDeepLinkTarget("soutii:////evil.com")).toBeNull();
    expect(parseNativeDeepLinkTarget("https://soutii.com//evil.com")).toBeNull();
    expect(parseNativeDeepLinkTarget("https://soutii.com/\\evil.com")).toBeNull();
    expect(parseNativeDeepLinkTarget("https://soutii.com@evil.com/pair")).toBeNull();
    expect(parseNativeDeepLinkTarget("http://soutii.com/pair?host=a&token=b")).toBeNull();
    expect(parseNativeDeepLinkTarget("https://soutii.com:8443/pair?host=a&token=b")).toBeNull();
    expect(parseNativeDeepLinkTarget("soutii://..")).toBeNull();
    expect(parseNativeDeepLinkTarget("soutii://farm/../etc")).toBeNull();
    expect(parseNativeDeepLinkTarget("https://evil.example/pair?host=x&token=y")).toBeNull();
    expect(parseNativeDeepLinkTarget("javascript:alert(1)")).toBeNull();

    // Strict /pair path matching
    expect(isPairingDeepLinkPath("/pair")).toBe(true);
    expect(isPairingDeepLinkPath("/pair?host=x&token=y")).toBe(true);
    expect(isPairingDeepLinkPath("/pair#token=y")).toBe(true);
    expect(isPairingDeepLinkPath("/pair//evil.com")).toBe(false);
    expect(isPairingDeepLinkPath("/pairing")).toBe(false);
  });

  it("routes selectionStart/Changed/End haptics and deduplicates status bar updates", async () => {
    const selectionStart = vi.fn(() => Promise.resolve());
    const selectionChanged = vi.fn(() => Promise.resolve());
    const selectionEnd = vi.fn(() => Promise.resolve());
    const impact = vi.fn(() => Promise.resolve());
    const notification = vi.fn(() => Promise.resolve());
    const setStyle = vi.fn(() => Promise.resolve());
    const setBackgroundColor = vi.fn(() => Promise.resolve());
    const setOverlaysWebView = vi.fn(() => Promise.resolve());

    stubCapacitor({
      isNativePlatform: () => true,
      getPlatform: () => "android",
      Plugins: {
        Haptics: { selectionStart, selectionChanged, selectionEnd, impact, notification },
        StatusBar: { setStyle, setBackgroundColor, setOverlaysWebView },
      },
    });

    triggerNativeHaptic("selection");
    triggerNativeHaptic("medium");
    triggerNativeHaptic("success");
    syncNativeStatusBar(true);
    syncNativeStatusBar(true);

    await vi.waitFor(() => {
      expect(selectionEnd).toHaveBeenCalledTimes(1);
    });
    expect(selectionStart).toHaveBeenCalledTimes(1);
    expect(selectionChanged).toHaveBeenCalledTimes(1);
    expect(impact).toHaveBeenCalledWith({ style: "MEDIUM" });
    expect(notification).toHaveBeenCalledWith({ type: "SUCCESS" });
    expect(setStyle).toHaveBeenCalledTimes(1);
    expect(setStyle).toHaveBeenCalledWith({ style: "DARK" });
    expect(setBackgroundColor).toHaveBeenCalledWith({ color: "#212822" });
    expect(setOverlaysWebView).toHaveBeenCalledWith({ overlay: true });
  });

  it("handles notification permission denial, deduplication, and scheduling", async () => {
    const requestPermissions = vi.fn(() => Promise.resolve({ display: "denied" }));
    const schedule = vi.fn(() => Promise.resolve());
    stubCapacitor({
      isNativePlatform: () => true,
      getPlatform: () => "ios",
      Plugins: {
        LocalNotifications: {
          checkPermissions: vi.fn(() => Promise.resolve({ display: "denied" })),
          requestPermissions,
          schedule,
        },
      },
    });

    expect(await requestNativeNotificationPermissionOnce()).toBe(false);
    expect(requestPermissions).not.toHaveBeenCalled();

    stubCapacitor({
      isNativePlatform: () => true,
      getPlatform: () => "ios",
      Plugins: {
        LocalNotifications: {
          checkPermissions: vi.fn(() => Promise.resolve({ display: "granted" })),
          schedule,
        },
      },
    });

    await notifyNativeAgentEvent({ id: "thread:1:alert", title: "Build fix", body: "Needs input" });
    expect(schedule).toHaveBeenCalledWith({
      notifications: [
        {
          id: hashNotificationId("thread:1:alert"),
          title: "Build fix",
          body: "Needs input",
        },
      ],
    });
    expect(hashNotificationId("thread:1:alert")).toBeGreaterThan(0);
  });

  it("runs back-button handlers in LIFO order before falling back", () => {
    const fallback = vi.fn();
    const outer = vi.fn(() => false);
    const inner = vi.fn(() => true);

    const unOuter = registerNativeBackHandler(outer);
    const unInner = registerNativeBackHandler(inner);

    dispatchNativeBackButton(true, fallback);
    expect(inner).toHaveBeenCalledTimes(1);
    expect(outer).not.toHaveBeenCalled();
    expect(fallback).not.toHaveBeenCalled();

    unInner();
    dispatchNativeBackButton(true, fallback);
    expect(outer).toHaveBeenCalledTimes(1);
    expect(fallback).toHaveBeenCalledWith(true);

    unOuter();
  });

  it("persists handled launch URLs across reloads via sessionStorage to prevent reload loops", async () => {
    const removeUrl = vi.fn(() => Promise.resolve());
    const removeBack = vi.fn(() => Promise.resolve());
    let urlCb: ((event: { url?: string }) => void) | undefined;
    const storage = createMemoryStorage();

    stubCapacitor(
      {
        isNativePlatform: () => true,
        getPlatform: () => "ios",
        Plugins: {
          App: {
            getLaunchUrl: vi.fn(() =>
              Promise.resolve({ url: "soutii://pair?host=127.0.0.1:4496&token=INIT1" }),
            ),
            addListener: vi.fn((eventName, cb) => {
              if (eventName === "appUrlOpen") {
                urlCb = cb;
                return Promise.resolve({ remove: removeUrl });
              }
              return Promise.resolve({ remove: removeBack });
            }),
          },
        },
      },
      storage,
    );

    const onDeepLink = vi.fn();
    const onFallbackBack = vi.fn();
    const dispose = installNativeMobileLifecycle({ onDeepLink, onFallbackBack });

    await vi.waitFor(() => {
      expect(onDeepLink).toHaveBeenCalledWith("/pair?host=127.0.0.1:4496&token=INIT1");
    });

    urlCb?.({ url: "soutii://farm" });
    expect(onDeepLink).toHaveBeenCalledWith("/farm");
    dispose();
    expect(removeUrl).toHaveBeenCalledTimes(1);
    expect(removeBack).toHaveBeenCalledTimes(1);

    // Simulate full page reload: clear in-memory state while preserving sessionStorage
    resetNativeMobileTestState();
    const onDeepLinkAfterReload = vi.fn();
    const dispose2 = installNativeMobileLifecycle({
      onDeepLink: onDeepLinkAfterReload,
      onFallbackBack,
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(onDeepLinkAfterReload).not.toHaveBeenCalled();
    dispose2();
  });
});
