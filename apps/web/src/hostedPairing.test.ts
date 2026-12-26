import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import {
  hasHostedPairingRequest,
  isHostedStaticApp,
  readHostedPairingRequest,
} from "./hostedPairing";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("hostedPairing", () => {
  it("reads hosted pairing host and query token parameters", () => {
    const url = new URL("https://soutii.com/pair?host=100.64.1.2:3773&token=ABCD1234");

    expect(readHostedPairingRequest(url)).toEqual({
      host: "100.64.1.2:3773",
      token: "ABCD1234",
      label: "",
    });
    expect(hasHostedPairingRequest(url)).toBe(true);
  });

  it("treats native Capacitor mobile shells as hosted static clients", () => {
    vi.stubGlobal("window", {
      location: { href: "capacitor://localhost/", origin: "capacitor://localhost" },
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => "ios",
      },
    });

    expect(isHostedStaticApp()).toBe(true);
    expect(isHostedStaticApp(new URL("capacitor://localhost/"))).toBe(true);
    expect(isHostedStaticApp(new URL("http://127.0.0.1:3773/"))).toBe(false);

    vi.stubGlobal("window", {
      location: { href: "https://localhost/", origin: "https://localhost" },
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => "android",
      },
    });

    expect(isHostedStaticApp()).toBe(true);
    expect(isHostedStaticApp(new URL("https://localhost/"))).toBe(true);
    expect(isHostedStaticApp(new URL("http://127.0.0.1:3773/"))).toBe(false);
  });
});
