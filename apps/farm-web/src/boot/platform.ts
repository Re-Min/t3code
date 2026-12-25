import { bootstrapRemoteBearerSession } from "@t3tools/client-runtime/authorization";
import {
  BearerConnectionCredential,
  BearerConnectionProfile,
  BearerConnectionRegistration,
  BearerConnectionTarget,
  ConnectionBlockedError,
  ConnectionTransientError,
  Connectivity,
  PrimaryConnectionRegistration,
  PrimaryConnectionTarget,
  Wakeups,
  type NetworkStatus,
  type PlatformConnectionRegistration,
} from "@t3tools/client-runtime/connection";
import { fetchRemoteEnvironmentDescriptor } from "@t3tools/client-runtime/environment";
import { ClientCapabilities, PlatformConnectionSource } from "@t3tools/client-runtime/platform";
import { layerRemoteHttpClient } from "@t3tools/client-runtime/rpc";
import {
  AuthStandardClientScopes,
  type AuthClientPresentationMetadata,
} from "@t3tools/contracts/auth";
import { PRIMARY_LOCAL_ENVIRONMENT_ID } from "@t3tools/contracts/ipc";
import * as Clock from "effect/Clock";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FetchHttpClient from "effect/http/FetchHttpClient";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientError from "effect/http/HttpClientError";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Queue from "effect/Queue";
import * as Ref from "effect/Ref";
import * as Stream from "effect/Stream";

import {
  desktopLocalConnectionId,
  isDesktopEnvironment,
  readDesktopBootstraps,
  readDesktopPrimaryBearerToken,
} from "./desktopBridge";
import { isSameOriginBrowser, resolvePrimaryEndpoints } from "./primaryAuth";
import { storageLayer } from "./storage";

function currentClientMetadata(): AuthClientPresentationMetadata {
  return {
    label: isDesktopEnvironment() ? "T3 Farm Desktop" : "T3 Farm Web",
    surface: isDesktopEnvironment() ? "desktop" : "web",
    deviceType: "desktop",
  };
}

function makePrimaryHttpLayer() {
  return Layer.unwrap(
    Effect.sync(() => {
      const base = layerRemoteHttpClient((input, init) => globalThis.fetch(input, init));
      if (isSameOriginBrowser()) {
        return Layer.merge(
          base,
          Layer.succeed(FetchHttpClient.RequestInit, { credentials: "include" }),
        );
      }
      const bearerClient = Layer.effect(
        HttpClient.HttpClient,
        Effect.map(HttpClient.HttpClient, (client) =>
          client.pipe(
            HttpClient.mapRequestEffect((request) =>
              Effect.tryPromise({
                try: readDesktopPrimaryBearerToken,
                catch: (cause) =>
                  new HttpClientError.HttpClientError({
                    reason: new HttpClientError.TransportError({ request, cause }),
                  }),
              }).pipe(
                Effect.map((token) =>
                  token ? HttpClientRequest.bearerToken(request, token) : request,
                ),
              ),
            ),
          ),
        ),
      ).pipe(Layer.provide(base));
      return Layer.merge(
        bearerClient,
        Layer.succeed(FetchHttpClient.RequestInit, { credentials: "omit" }),
      );
    }),
  );
}

const currentNetworkStatus = (): NetworkStatus =>
  typeof navigator !== "undefined" && navigator.onLine === false ? "offline" : "online";

const layerConnectivity = Connectivity.layer({
  status: Effect.sync(currentNetworkStatus),
  changes: Stream.callback<NetworkStatus>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        if (typeof window === "undefined") return () => {};
        const emit = () => {
          Queue.offerUnsafe(queue, currentNetworkStatus());
        };
        window.addEventListener("online", emit);
        window.addEventListener("offline", emit);
        return () => {
          window.removeEventListener("online", emit);
          window.removeEventListener("offline", emit);
        };
      }),
      (cleanup) => Effect.sync(cleanup),
    ).pipe(Effect.asVoid),
  ),
});

const layerWakeups = Wakeups.layer({
  changes: Stream.callback<Wakeups.ConnectionWakeup>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        if (typeof window === "undefined" || typeof document === "undefined") return () => {};
        const onVisibility = () => {
          if (document.visibilityState === "visible") {
            Queue.offerUnsafe(queue, "application-active-probe");
          }
        };
        const onFocus = () => {
          Queue.offerUnsafe(queue, "application-focused");
        };
        const onOnline = () => {
          Queue.offerUnsafe(queue, "network-changed");
        };
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("focus", onFocus);
        window.addEventListener("online", onOnline);
        const unsubResume = window.desktopBridge?.onSystemResume?.(() => {
          Queue.offerUnsafe(queue, "application-active-long");
        });
        return () => {
          document.removeEventListener("visibilitychange", onVisibility);
          window.removeEventListener("focus", onFocus);
          window.removeEventListener("online", onOnline);
          unsubResume?.();
        };
      }),
      (cleanup) => Effect.sync(cleanup),
    ).pipe(Effect.asVoid),
  ),
});

const layerCapabilities = Layer.effectContext(
  Effect.sync(() => {
    const presentation = ClientCapabilities.ClientPresentation.of({
      metadata: currentClientMetadata(),
    });
    const cloudSession = ClientCapabilities.CloudSession.of({
      identity: Effect.succeedNone,
      clerkToken: Effect.fail(
        new ConnectionBlockedError({
          reason: "authentication",
          detail: "请在 Classic 设置中登录 T3 Connect 以连接云端中继环境。",
        }),
      ),
    });
    const identity = ClientCapabilities.RelayDeviceIdentity.of({
      deviceId: Effect.succeedNone,
    });
    const primaryAuth = ClientCapabilities.PrimaryEnvironmentAuth.of({
      bearerToken: Effect.tryPromise({
        try: readDesktopPrimaryBearerToken,
        catch: (cause) =>
          new ConnectionTransientError({
            reason: "remote-unavailable",
            detail: `无法读取桌面端本地凭证: ${String(cause)}`,
          }),
      }).pipe(Effect.map(Option.fromNullishOr)),
    });
    const ssh = ClientCapabilities.SshEnvironmentGateway.of({
      provision: Effect.fn("ClientCapabilities.SshEnvironmentGateway.provision")(() =>
        Effect.fail(
          new ConnectionBlockedError({
            reason: "unsupported",
            detail: "请在桌面端 Classic 连接管理中配置 SSH 环境。",
          }),
        ),
      ),
      prepare: Effect.fn("ClientCapabilities.SshEnvironmentGateway.prepare")(() =>
        Effect.fail(
          new ConnectionBlockedError({
            reason: "unsupported",
            detail: "请在桌面端 Classic 连接管理中连接 SSH 环境。",
          }),
        ),
      ),
      disconnect: Effect.fn("ClientCapabilities.SshEnvironmentGateway.disconnect")(
        () => Effect.void,
      ),
    });

    return Context.make(ClientCapabilities.CloudSession, cloudSession).pipe(
      Context.add(ClientCapabilities.PrimaryEnvironmentAuth, primaryAuth),
      Context.add(ClientCapabilities.RelayDeviceIdentity, identity),
      Context.add(ClientCapabilities.ClientPresentation, presentation),
      Context.add(ClientCapabilities.SshEnvironmentGateway, ssh),
    );
  }),
);

interface CachedReg {
  readonly signature: string;
  readonly registration: PlatformConnectionRegistration;
  readonly refreshAtEpochMs?: number;
}

const layerPlatformConnectionSource = Layer.effect(
  PlatformConnectionSource.PlatformConnectionSource,
  Effect.gen(function* () {
    const cacheRef = yield* Ref.make(new Map<string, CachedReg>());
    const primaryHttpLayer = makePrimaryHttpLayer();

    const pollOnce: Effect.Effect<ReadonlyArray<PlatformConnectionRegistration>> = Effect.gen(
      function* () {
        const previous = yield* Ref.get(cacheRef);
        const now = yield* Clock.currentTimeMillis;
        const next = new Map<string, CachedReg>();
        const registrations: Array<PlatformConnectionRegistration> = [];

        const primaryEp = resolvePrimaryEndpoints();
        if (primaryEp !== null) {
          const sig = `primary|${primaryEp.httpBaseUrl}|${primaryEp.wsBaseUrl}`;
          const cached = previous.get(PRIMARY_LOCAL_ENVIRONMENT_ID);
          if (cached && cached.signature === sig) {
            next.set(PRIMARY_LOCAL_ENVIRONMENT_ID, cached);
            registrations.push(cached.registration);
          } else {
            const built = yield* fetchRemoteEnvironmentDescriptor({
              httpBaseUrl: primaryEp.httpBaseUrl,
            }).pipe(
              Effect.provide(primaryHttpLayer),
              Effect.map(
                (descriptor) =>
                  new PrimaryConnectionRegistration({
                    target: new PrimaryConnectionTarget({
                      environmentId: descriptor.environmentId,
                      label: descriptor.label,
                      httpBaseUrl: primaryEp.httpBaseUrl,
                      wsBaseUrl: primaryEp.wsBaseUrl,
                    }),
                  }),
              ),
              Effect.option,
            );
            if (Option.isSome(built)) {
              next.set(PRIMARY_LOCAL_ENVIRONMENT_ID, { signature: sig, registration: built.value });
              registrations.push(built.value);
            }
          }
        }

        const desktopSnap = readDesktopBootstraps();
        for (const entry of desktopSnap.secondaries) {
          if (!entry.httpBaseUrl || !entry.wsBaseUrl || !entry.bootstrapToken) continue;
          const sig = `${entry.httpBaseUrl}|${entry.wsBaseUrl}|${entry.bootstrapToken}`;
          const cached = previous.get(entry.id);
          if (
            cached &&
            cached.signature === sig &&
            (!cached.refreshAtEpochMs || now < cached.refreshAtEpochMs)
          ) {
            next.set(entry.id, cached);
            registrations.push(cached.registration);
            continue;
          }
          const httpBaseUrl = entry.httpBaseUrl;
          const wsBaseUrl = entry.wsBaseUrl;
          const bootstrapToken = entry.bootstrapToken;
          const built = yield* Effect.gen(function* () {
            const descriptor = yield* fetchRemoteEnvironmentDescriptor({ httpBaseUrl });
            const issuedAt = yield* Clock.currentTimeMillis;
            const access = yield* bootstrapRemoteBearerSession({
              httpBaseUrl,
              credential: bootstrapToken,
              scopes: AuthStandardClientScopes,
              clientMetadata: currentClientMetadata(),
            });
            const connectionId = desktopLocalConnectionId(entry.id);
            const label = entry.label || descriptor.label;
            return {
              registration: new BearerConnectionRegistration({
                target: new BearerConnectionTarget({
                  environmentId: descriptor.environmentId,
                  label,
                  connectionId,
                }),
                profile: new BearerConnectionProfile({
                  connectionId,
                  environmentId: descriptor.environmentId,
                  label,
                  httpBaseUrl,
                  wsBaseUrl,
                }),
                credential: new BearerConnectionCredential({ token: access.access_token }),
              }),
              refreshAtEpochMs: issuedAt + Math.max(0, access.expires_in * 1000 - 5_000),
            };
          }).pipe(Effect.option);
          if (Option.isSome(built)) {
            next.set(entry.id, {
              signature: sig,
              registration: built.value.registration,
              refreshAtEpochMs: built.value.refreshAtEpochMs,
            });
            registrations.push(built.value.registration);
          }
        }

        yield* Ref.set(cacheRef, next);
        return registrations as ReadonlyArray<PlatformConnectionRegistration>;
      },
    ).pipe(Effect.provide(FetchHttpClient.layer));

    return PlatformConnectionSource.PlatformConnectionSource.of({
      registrations: Stream.concat(
        Stream.fromEffect(pollOnce),
        Stream.tick("3 seconds").pipe(Stream.mapEffect(() => pollOnce)),
      ),
    });
  }),
);

export const platformLayer = Layer.mergeAll(
  storageLayer,
  layerConnectivity,
  layerWakeups,
  layerCapabilities,
  layerPlatformConnectionSource,
);
