import type { ConnectionTarget } from "@t3tools/client-runtime/connection";
import {
  PRIMARY_LOCAL_ENVIRONMENT_ID,
  type DesktopEnvironmentBootstrap,
} from "@t3tools/contracts/ipc";

const DESKTOP_LOCAL_CONNECTION_ID_PREFIX = "local:";

export function isDesktopEnvironment(): boolean {
  return typeof window !== "undefined" && window.desktopBridge !== undefined;
}

export function desktopLocalConnectionId(backendId: string): string {
  return `${DESKTOP_LOCAL_CONNECTION_ID_PREFIX}${backendId}`;
}

export function isDesktopLocalConnectionTarget(
  target: ConnectionTarget,
): target is Extract<ConnectionTarget, { readonly _tag: "BearerConnectionTarget" }> {
  return (
    target._tag === "BearerConnectionTarget" &&
    target.connectionId.startsWith(DESKTOP_LOCAL_CONNECTION_ID_PREFIX)
  );
}

let cachedBearerPromise: Promise<string | null> | null = null;

export function readDesktopPrimaryBearerToken(): Promise<string | null> {
  if (typeof window === "undefined" || !window.desktopBridge) {
    return Promise.resolve(null);
  }
  cachedBearerPromise ??= window.desktopBridge.getLocalEnvironmentBearerToken().catch((error) => {
    cachedBearerPromise = null;
    throw error;
  });
  return cachedBearerPromise;
}

export interface DesktopBootstrapsSnapshot {
  readonly primary: DesktopEnvironmentBootstrap | null;
  readonly secondaries: ReadonlyArray<DesktopEnvironmentBootstrap>;
}

export function readDesktopBootstraps(): DesktopBootstrapsSnapshot {
  const bridge = typeof window === "undefined" ? undefined : window.desktopBridge;
  if (!bridge) {
    return { primary: null, secondaries: [] };
  }
  const list = bridge.getLocalEnvironmentBootstraps();
  return {
    primary: list.find((entry) => entry.id === PRIMARY_LOCAL_ENVIRONMENT_ID) ?? null,
    secondaries: list.filter((entry) => entry.id !== PRIMARY_LOCAL_ENVIRONMENT_ID),
  };
}

export async function pickLocalFolder(): Promise<string | null> {
  const bridge = typeof window === "undefined" ? undefined : window.desktopBridge;
  if (!bridge?.pickFolder) {
    return null;
  }
  const picked = await bridge.pickFolder();
  return picked ?? null;
}

export function restoreBundledClassicFrontend(): Promise<void> {
  const bridge = typeof window === "undefined" ? undefined : window.desktopBridge;
  if (bridge?.restoreBundledFrontend) {
    return bridge.restoreBundledFrontend();
  }
  return Promise.resolve();
}
