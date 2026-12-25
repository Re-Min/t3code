import * as ClientState from "@t3tools/client-runtime/state/client-state";
import { Connection } from "@t3tools/client-runtime/connection";
import { ClientCapabilities } from "@t3tools/client-runtime/platform";
import { layerRemoteHttpClient } from "@t3tools/client-runtime/rpc";
import { PullRequestDiffLoader } from "@t3tools/client-runtime/state/pull-requests";
import type { ServerConfigSubscriptionOptions } from "@t3tools/client-runtime/state/server";
import { ShellSnapshotLoader } from "@t3tools/client-runtime/state/shell";
import {
  BoundedThreadSnapshotLoader,
  ThreadHistoryController,
} from "@t3tools/client-runtime/state/threads";
import * as Layer from "effect/Layer";
import * as Atom from "effect/reactivity/Atom";
import * as Socket from "effect/socket/Socket";

import { cryptoLayer, managedRelayLayer } from "./dpop";
import { platformLayer } from "./platform";

export const FARM_SERVER_CONFIG_SUBSCRIPTION_OPTIONS = {
  keybindingsOverridesOnly: true,
  sparseSettings: true,
  environmentThemes: false,
  usageLimitSources: true,
  hostPressure: true,
  usageLimitsCommand: true,
  providerCatalogsOnDemand: true,
  providerCatalogDigests: true,
  providerStatusDeltas: true,
  modelCapabilityProfiles: true,
} satisfies ServerConfigSubscriptionOptions;

function configuredRelayUrl(): string {
  const fromDesktop =
    typeof window !== "undefined" ? window.desktopBridge?.connectConfig?.relayUrl?.trim() : "";
  const fromEnv = (import.meta.env.VITE_T3CODE_RELAY_URL as string | undefined)?.trim() ?? "";
  return fromDesktop || fromEnv || "http://relay.invalid";
}

const baseHttpLayer = layerRemoteHttpClient((input, init) => globalThis.fetch(input, init));

const baseRuntimeLayer = Layer.mergeAll(
  baseHttpLayer,
  cryptoLayer,
  Socket.layerWebSocketConstructorGlobal,
  managedRelayLayer(configuredRelayUrl()).pipe(
    Layer.provide(Layer.mergeAll(baseHttpLayer, cryptoLayer)),
  ),
);

const providedPlatformLayer = platformLayer.pipe(Layer.provide(baseRuntimeLayer));

const snapshotLoaderLayer = Layer.mergeAll(
  BoundedThreadSnapshotLoader.layer,
  ShellSnapshotLoader.layer,
  ThreadHistoryController.layer,
  PullRequestDiffLoader.layer,
  Layer.succeed(ClientCapabilities.TimelineHistoryGaps, true),
);

const clientStateLayer = ClientState.layer();

const fullConnectionLayer = clientStateLayer.pipe(
  Layer.provideMerge(snapshotLoaderLayer),
  Layer.provideMerge(
    Connection.layerWithOptions({
      ...FARM_SERVER_CONFIG_SUBSCRIPTION_OPTIONS,
      pingInterval: "10 seconds",
    }),
  ),
  Layer.provideMerge(Layer.mergeAll(baseRuntimeLayer, providedPlatformLayer)),
);

export const connectionAtomRuntime = Atom.runtime(fullConnectionLayer);
