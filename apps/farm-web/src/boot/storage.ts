import { TokenStore } from "@t3tools/client-runtime/authorization";
import {
  CredentialStore,
  ProfileStore,
  type ConnectionCredential,
  type ConnectionProfile,
  type ConnectionRegistration,
  type ConnectionTarget,
  type PersistedConnectionTarget,
} from "@t3tools/client-runtime/connection";
import {
  ConnectionPersistenceError,
  Persistence,
  type ShellCacheOrigin,
} from "@t3tools/client-runtime/platform";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { VcsListRefsResult } from "@t3tools/contracts/git";
import type {
  OrchestrationV2ShellSnapshot,
  OrchestrationV2ThreadDetailSnapshot,
} from "@t3tools/contracts/orchestrationV2";
import type { ServerConfig } from "@t3tools/contracts/server";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";

/**
 * Clean, self-contained persistence layer for `apps/farm-web`.
 * Uses an isolated `t3farm:*` localStorage namespace for connection preferences so
 * it never conflicts with `apps/web`'s binary IndexedDB v5 format, while keeping
 * live shells, threads, server configs, and VCS refs warm in memory per session.
 */

const CATALOG_KEY = "t3farm:catalog:v1";

interface StoredCatalogState {
  targets: Array<PersistedConnectionTarget>;
  disabled: Array<EnvironmentId>;
  removed: Array<EnvironmentId>;
  pinned: Array<EnvironmentId>;
  lastRoutes: Record<string, string>;
}

function readCatalogState(): StoredCatalogState {
  const empty: StoredCatalogState = {
    targets: [],
    disabled: [],
    removed: [],
    pinned: [],
    lastRoutes: {},
  };
  if (typeof window === "undefined") return empty;
  try {
    const raw = window.localStorage.getItem(CATALOG_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<StoredCatalogState>;
    return {
      targets: Array.isArray(parsed.targets) ? parsed.targets : [],
      disabled: Array.isArray(parsed.disabled) ? parsed.disabled : [],
      removed: Array.isArray(parsed.removed) ? parsed.removed : [],
      pinned: Array.isArray(parsed.pinned) ? parsed.pinned : [],
      lastRoutes:
        parsed.lastRoutes && typeof parsed.lastRoutes === "object" ? parsed.lastRoutes : {},
    };
  } catch {
    return empty;
  }
}

function writeCatalogState(state: StoredCatalogState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CATALOG_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in restricted webviews.
  }
}

export const storageLayer = Layer.effectContext(
  Effect.sync(() => {
    let catalog = readCatalogState();
    const profiles = new Map<string, ConnectionProfile>();
    const credentials = new Map<string, ConnectionCredential>();
    const dpopTokens = new Map<EnvironmentId, TokenStore.RemoteDpopAccessToken>();
    const shells = new Map<EnvironmentId, Persistence.CachedShellSnapshot>();
    const threads = new Map<string, OrchestrationV2ThreadDetailSnapshot>();
    const serverConfigs = new Map<EnvironmentId, ServerConfig>();
    const vcsRefs = new Map<string, VcsListRefsResult>();

    const threadCacheKey = (envId: EnvironmentId, threadId: ThreadId) => `${envId}:${threadId}`;
    const vcsCacheKey = (envId: EnvironmentId, cwd: string) => `${envId}:${cwd}`;

    const targetStore = Persistence.ConnectionTargetStore.of({
      list: Effect.sync(() => catalog.targets as ReadonlyArray<ConnectionTarget>),
      listDisabled: Effect.sync(() => catalog.disabled),
      listRemoved: Effect.sync(() => catalog.removed),
      listPinned: Effect.sync(() => catalog.pinned),
      listLastConnectedRoutes: Effect.sync(
        () => new Map(Object.entries(catalog.lastRoutes) as Array<[EnvironmentId, string]>),
      ),
    });

    const registrationStore = Persistence.ConnectionRegistrationStore.of({
      register: Effect.fn("Persistence.ConnectionRegistrationStore.register")(
        (registration: ConnectionRegistration, routes: ReadonlyArray<PersistedConnectionTarget>) =>
          Effect.sync(() => {
            const envId = registration.target.environmentId;
            const rest = catalog.targets.filter((t) => t.environmentId !== envId);
            catalog = {
              ...catalog,
              targets: [...rest, ...routes],
              removed: catalog.removed.filter((id) => id !== envId),
            };
            if (registration._tag === "BearerConnectionRegistration") {
              profiles.set(registration.profile.connectionId, registration.profile);
              credentials.set(registration.profile.connectionId, registration.credential);
            } else if (registration._tag === "SshConnectionRegistration") {
              profiles.set(registration.profile.connectionId, registration.profile);
              credentials.set(registration.profile.connectionId, registration.credential);
            }
            writeCatalogState(catalog);
          }),
      ),
      setRoutes: Effect.fn("Persistence.ConnectionRegistrationStore.setRoutes")(
        (environmentId, routes) =>
          Effect.sync(() => {
            const rest = catalog.targets.filter((t) => t.environmentId !== environmentId);
            catalog = { ...catalog, targets: [...rest, ...routes] };
            writeCatalogState(catalog);
          }),
      ),
      remove: Effect.fn("Persistence.ConnectionRegistrationStore.remove")(
        (environmentId, options) =>
          Effect.sync(() => {
            const removedSet = new Set(catalog.removed);
            removedSet.add(environmentId);
            const nextLastRoutes = { ...catalog.lastRoutes };
            delete nextLastRoutes[environmentId];
            catalog = {
              targets: catalog.targets.filter((t) => t.environmentId !== environmentId),
              disabled: catalog.disabled.filter((id) => id !== environmentId),
              removed: [...removedSet],
              pinned: options?.preservePin
                ? catalog.pinned
                : catalog.pinned.filter((id) => id !== environmentId),
              lastRoutes: nextLastRoutes,
            };
            writeCatalogState(catalog);
          }),
      ),
      setEnabled: Effect.fn("Persistence.ConnectionRegistrationStore.setEnabled")(
        (environmentId, enabled) =>
          Effect.sync(() => {
            const next = enabled
              ? catalog.disabled.filter((id) => id !== environmentId)
              : [...new Set([...catalog.disabled, environmentId])];
            catalog = { ...catalog, disabled: next };
            writeCatalogState(catalog);
          }),
      ),
      forgetRemoved: Effect.sync(() => {
        catalog = { ...catalog, removed: [] };
        writeCatalogState(catalog);
      }),
      setPinned: Effect.fn("Persistence.ConnectionRegistrationStore.setPinned")(
        (environmentId, pinned) =>
          Effect.sync(() => {
            const next = pinned
              ? [...new Set([...catalog.pinned, environmentId])]
              : catalog.pinned.filter((id) => id !== environmentId);
            catalog = { ...catalog, pinned: next };
            writeCatalogState(catalog);
          }),
      ),
      setLastConnectedRoute: Effect.fn(
        "Persistence.ConnectionRegistrationStore.setLastConnectedRoute",
      )((environmentId, routeId) =>
        Effect.sync(() => {
          const nextLastRoutes = { ...catalog.lastRoutes };
          if (routeId === null) {
            delete nextLastRoutes[environmentId];
          } else {
            nextLastRoutes[environmentId] = routeId;
          }
          catalog = { ...catalog, lastRoutes: nextLastRoutes };
          writeCatalogState(catalog);
        }),
      ),
    });

    const profileStore = ProfileStore.make({
      get: (connectionId) => Effect.sync(() => Option.fromNullishOr(profiles.get(connectionId))),
      put: (profile) =>
        Effect.sync(() => {
          profiles.set(profile.connectionId, profile);
        }),
      remove: (connectionId) =>
        Effect.sync(() => {
          profiles.delete(connectionId);
        }),
    });

    const credentialStore = CredentialStore.make({
      get: (connectionId) => Effect.sync(() => Option.fromNullishOr(credentials.get(connectionId))),
      put: (connectionId, credential) =>
        Effect.sync(() => {
          credentials.set(connectionId, credential);
        }),
      remove: (connectionId) =>
        Effect.sync(() => {
          credentials.delete(connectionId);
        }),
    });

    const remoteTokenStore = TokenStore.make({
      get: (environmentId) =>
        Effect.sync(() => Option.fromNullishOr(dpopTokens.get(environmentId))),
      put: (token) =>
        Effect.sync(() => {
          dpopTokens.set(token.environmentId, token);
        }),
      remove: (environmentId) =>
        Effect.sync(() => {
          dpopTokens.delete(environmentId);
        }),
    });

    const cacheStore = Persistence.EnvironmentCacheStore.of({
      loadShell: Effect.fn("Persistence.EnvironmentCacheStore.loadShell")((environmentId) =>
        Effect.sync(() => Option.fromNullishOr(shells.get(environmentId))),
      ),
      saveShell: Effect.fn("Persistence.EnvironmentCacheStore.saveShell")(
        (
          environmentId: EnvironmentId,
          snapshot: OrchestrationV2ShellSnapshot,
          origin?: ShellCacheOrigin,
        ) =>
          Effect.sync(() => {
            shells.set(environmentId, {
              ...snapshot,
              ...(origin !== undefined ? { origin } : {}),
            });
          }),
      ),
      loadThread: Effect.fn("Persistence.EnvironmentCacheStore.loadThread")(
        (environmentId, threadId) =>
          Effect.sync(() =>
            Option.fromNullishOr(threads.get(threadCacheKey(environmentId, threadId))),
          ),
      ),
      saveThread: Effect.fn("Persistence.EnvironmentCacheStore.saveThread")(
        (environmentId, snapshot) =>
          Effect.sync(() => {
            threads.set(threadCacheKey(environmentId, snapshot.projection.thread.id), snapshot);
          }),
      ),
      saveThreadIfNewer: Effect.fn("Persistence.EnvironmentCacheStore.saveThreadIfNewer")(
        (environmentId, snapshot, wanted) =>
          Effect.sync(() => {
            if (!wanted()) return false;
            const key = threadCacheKey(environmentId, snapshot.projection.thread.id);
            const existing = threads.get(key);
            if (existing !== undefined && existing.snapshotSequence >= snapshot.snapshotSequence) {
              return false;
            }
            threads.set(key, snapshot);
            return true;
          }),
      ),
      removeThread: Effect.fn("Persistence.EnvironmentCacheStore.removeThread")(
        (environmentId, threadId) =>
          Effect.sync(() => {
            threads.delete(threadCacheKey(environmentId, threadId));
          }),
      ),
      loadServerConfig: Effect.fn("Persistence.EnvironmentCacheStore.loadServerConfig")(
        (environmentId) =>
          Effect.sync(() => Option.fromNullishOr(serverConfigs.get(environmentId))),
      ),
      saveServerConfig: Effect.fn("Persistence.EnvironmentCacheStore.saveServerConfig")(
        (environmentId, config) =>
          Effect.sync(() => {
            serverConfigs.set(environmentId, config);
          }),
      ),
      loadVcsRefs: Effect.fn("Persistence.EnvironmentCacheStore.loadVcsRefs")(
        (environmentId, cwd) =>
          Effect.sync(() => Option.fromNullishOr(vcsRefs.get(vcsCacheKey(environmentId, cwd)))),
      ),
      saveVcsRefs: Effect.fn("Persistence.EnvironmentCacheStore.saveVcsRefs")(
        (environmentId, cwd, refs) =>
          Effect.sync(() => {
            vcsRefs.set(vcsCacheKey(environmentId, cwd), refs);
          }),
      ),
      removeVcsRefs: Effect.fn("Persistence.EnvironmentCacheStore.removeVcsRefs")(
        (environmentId, cwd) =>
          Effect.sync(() => {
            vcsRefs.delete(vcsCacheKey(environmentId, cwd));
          }),
      ),
      clearVcsRefs: Effect.fn("Persistence.EnvironmentCacheStore.clearVcsRefs")((environmentId) =>
        Effect.sync(() => {
          const prefix = `${environmentId}:`;
          for (const key of vcsRefs.keys()) {
            if (key.startsWith(prefix)) vcsRefs.delete(key);
          }
        }),
      ),
      clear: Effect.fn("Persistence.EnvironmentCacheStore.clear")((environmentId) =>
        Effect.sync(() => {
          shells.delete(environmentId);
          serverConfigs.delete(environmentId);
          const prefix = `${environmentId}:`;
          for (const key of threads.keys()) {
            if (key.startsWith(prefix)) threads.delete(key);
          }
          for (const key of vcsRefs.keys()) {
            if (key.startsWith(prefix)) vcsRefs.delete(key);
          }
        }),
      ),
    });

    // Keep error class referenced for strict types if extended later.
    void ConnectionPersistenceError;

    return Context.make(Persistence.ConnectionTargetStore, targetStore).pipe(
      Context.add(Persistence.ConnectionRegistrationStore, registrationStore),
      Context.add(ProfileStore.ConnectionProfileStore, profileStore),
      Context.add(CredentialStore.ConnectionCredentialStore, credentialStore),
      Context.add(TokenStore.RemoteDpopAccessTokenStore, remoteTokenStore),
      Context.add(Persistence.EnvironmentCacheStore, cacheStore),
    );
  }),
);
