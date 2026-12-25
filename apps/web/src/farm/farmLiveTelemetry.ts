import { useAtomValue } from "@effect/atom-react";
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { AuthTerminalReadScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";

import { environmentAtomList, environmentIdsKey } from "~/state/environmentAtomList";
import { previewEnvironment } from "~/state/preview";
import { useEnvironmentsWithScope } from "~/state/session";
import { terminalEnvironment } from "~/state/terminal";

const EMPTY_COUNTS: ReadonlyMap<string, number> = new Map();

const envLocalServerCountsFamily = Atom.family((environmentId: EnvironmentId) =>
  Atom.make((get) => {
    const query = get(previewEnvironment.discoveredServers({ environmentId, input: {} }));
    if (!AsyncResult.isSuccess(query)) return "[]";
    const counts = new Map<string, number>();
    for (const server of query.value.servers) {
      const threadId = server.terminal?.threadId ?? server.agent?.threadId ?? null;
      if (!threadId) continue;
      const key = scopedThreadKey(scopeThreadRef(environmentId, threadId));
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts.size === 0 ? "[]" : JSON.stringify([...counts.entries()]);
  }).pipe(Atom.withLabel(`farm-local-server-counts:${environmentId}`)),
);

const envLocalServerCountsListAtom = environmentAtomList(
  "farm-local-server-counts",
  envLocalServerCountsFamily,
);

/** Per-environment count of running dev servers keyed by `${environmentId}:${threadId}`. */
export function useFarmLocalServerCountsByThreadKey(
  environmentIds: ReadonlyArray<EnvironmentId>,
): ReadonlyMap<string, number> {
  const encoded = useAtomValue(
    envLocalServerCountsListAtom(environmentIdsKey(environmentIds)),
    (results) => {
      const merged: Array<[string, number]> = [];
      for (const raw of results) {
        if (raw === "[]") continue;
        for (const entry of JSON.parse(raw) as Array<[string, number]>) {
          merged.push(entry);
        }
      }
      return merged.length === 0 ? "" : JSON.stringify(merged);
    },
  );
  return encoded === "" ? EMPTY_COUNTS : new Map(JSON.parse(encoded) as Array<[string, number]>);
}

const envRunningTerminalCountsFamily = Atom.family((environmentId: EnvironmentId) =>
  Atom.make((get) => {
    const metadata = get(terminalEnvironment.metadata({ environmentId, input: null }));
    if (metadata._tag !== "Success") return "[]";
    const counts = new Map<string, number>();
    for (const summary of metadata.value) {
      if (!summary.hasRunningSubprocess) continue;
      const key = `${environmentId}:${summary.threadId}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return counts.size === 0 ? "[]" : JSON.stringify([...counts.entries()]);
  }).pipe(Atom.withLabel(`farm-running-terminal-counts:${environmentId}`)),
);

const envRunningTerminalCountsListAtom = environmentAtomList(
  "farm-running-terminal-counts",
  envRunningTerminalCountsFamily,
);

/** Per-environment count of running terminal subprocesses keyed by `${environmentId}:${threadId}`. */
export function useFarmRunningTerminalCountsByThreadKey(
  environmentIds: ReadonlyArray<EnvironmentId>,
): ReadonlyMap<string, number> {
  const readable = useEnvironmentsWithScope(
    environmentIds.map((environmentId) => ({ environmentId })),
    AuthTerminalReadScope,
  );
  const readableIds = environmentIds.filter((environmentId) => readable.has(environmentId));
  const encoded = useAtomValue(
    envRunningTerminalCountsListAtom(environmentIdsKey(readableIds)),
    (results) => {
      const merged: Array<[string, number]> = [];
      for (const raw of results) {
        if (raw === "[]") continue;
        for (const entry of JSON.parse(raw) as Array<[string, number]>) {
          merged.push(entry);
        }
      }
      return merged.length === 0 ? "" : JSON.stringify(merged);
    },
  );
  return encoded === "" ? EMPTY_COUNTS : new Map(JSON.parse(encoded) as Array<[string, number]>);
}
