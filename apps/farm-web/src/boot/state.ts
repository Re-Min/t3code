import { createEnvironmentCatalogAtoms } from "@t3tools/client-runtime/state/connections";
import { createGitEnvironmentAtoms } from "@t3tools/client-runtime/state/git";
import { createOrchestrationEnvironmentAtoms } from "@t3tools/client-runtime/state/orchestration";
import {
  createEnvironmentPresentationAtoms,
  createEnvironmentSummaryAtoms,
} from "@t3tools/client-runtime/state/presentation";
import {
  createEnvironmentProjectAtoms,
  createProjectEnvironmentAtoms,
} from "@t3tools/client-runtime/state/projects";
import { createReviewEnvironmentAtoms } from "@t3tools/client-runtime/state/review";
import {
  createEnvironmentRpcCommand,
  createEnvironmentRpcQueryAtomFamily,
  createEnvironmentRpcSubscriptionAtomFamily,
} from "@t3tools/client-runtime/state/runtime";
import { ORCHESTRATION_V2_WS_METHODS } from "@t3tools/contracts/orchestrationV2";
import { createServerEnvironmentAtoms } from "@t3tools/client-runtime/state/server";
import { createEnvironmentSessionAtoms } from "@t3tools/client-runtime/state/session";
import {
  createEnvironmentServerConfigsAtom,
  createEnvironmentShellAtoms,
  createEnvironmentSnapshotAtom,
  createShellEnvironmentAtoms,
  type EnvironmentShellStatus,
} from "@t3tools/client-runtime/state/shell";
import { createTerminalEnvironmentAtoms } from "@t3tools/client-runtime/state/terminal";
import {
  createEnvironmentThreadDetailAtoms,
  createEnvironmentThreadShellAtoms,
  createEnvironmentThreadStateAtoms,
  createOlderSettledThreadAtoms,
  createThreadEnvironmentAtoms,
  createThreadFamilyAtoms,
} from "@t3tools/client-runtime/state/threads";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { HostPressure } from "@t3tools/contracts/resourceTelemetry";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";

import { connectionAtomRuntime } from "./runtime";

export const environmentCatalog = createEnvironmentCatalogAtoms(connectionAtomRuntime);
export const environmentSession = createEnvironmentSessionAtoms(connectionAtomRuntime);
export const serverEnvironment = createServerEnvironmentAtoms(connectionAtomRuntime, {
  initialConfigValueAtom: environmentSession.initialConfigValueAtom,
  omitRefreshedProviders: true,
});
export const environmentServerConfigsAtom = createEnvironmentServerConfigsAtom({
  catalogValueAtom: environmentCatalog.catalogValueAtom,
  serverConfigValueAtom: serverEnvironment.configValueAtom,
});

export const environmentPresentations = createEnvironmentPresentationAtoms({
  catalogValueAtom: environmentCatalog.catalogValueAtom,
  stateAtom: environmentCatalog.stateAtom,
  serverConfigValueAtom: serverEnvironment.configValueAtom,
});
export const environmentSummaries = createEnvironmentSummaryAtoms({
  catalogValueAtom: environmentCatalog.catalogValueAtom,
  presentationAtom: environmentPresentations.presentationAtom,
});

export const environmentHostPressureAtom = Atom.make((get) => {
  const next = new Map<EnvironmentId, HostPressure>();
  for (const [environmentId, config] of get(environmentServerConfigsAtom)) {
    if (config.hostPressure !== undefined) {
      next.set(environmentId, config.hostPressure);
    }
  }
  return next as ReadonlyMap<EnvironmentId, HostPressure>;
});

export const shellEnvironment = createShellEnvironmentAtoms(connectionAtomRuntime);
export const environmentShell = createEnvironmentShellAtoms(connectionAtomRuntime);
export const environmentSnapshotAtom = createEnvironmentSnapshotAtom(environmentShell.stateAtom);

export const environmentProjects = createEnvironmentProjectAtoms({
  catalogValueAtom: environmentCatalog.catalogValueAtom,
  snapshotAtom: environmentSnapshotAtom,
  serverConfigValueAtom: serverEnvironment.configValueAtom,
});
export const projectEnvironment = createProjectEnvironmentAtoms(connectionAtomRuntime, {
  projectAtom: environmentProjects.projectAtom,
});

export const threadFamilies = createThreadFamilyAtoms(
  connectionAtomRuntime,
  environmentShell.stateAtom,
);
export const olderSettledThreads = createOlderSettledThreadAtoms(
  connectionAtomRuntime,
  environmentShell.stateAtom,
);
export const threadEnvironment = createThreadEnvironmentAtoms(
  connectionAtomRuntime,
  threadFamilies.snapshotAtom,
  environmentShell.commandHistoryAtom,
);
const environmentThreads = createEnvironmentThreadStateAtoms(connectionAtomRuntime);
export const environmentThreadStateAtom = environmentThreads.stateAtom;
export const environmentThreadDetails = createEnvironmentThreadDetailAtoms(
  environmentThreads.stateAtom,
);
export const environmentThreadShells = createEnvironmentThreadShellAtoms({
  catalogValueAtom: environmentCatalog.catalogValueAtom,
  connectionPhaseAtom: environmentPresentations.connectionPhaseAtom,
  snapshotAtom: threadEnvironment.snapshotAtom,
  shellStateAtom: environmentShell.stateValueAtom,
  threadFamilyAtom: threadFamilies.familyAtom,
  hiddenThreadTagsAtom: serverEnvironment.hiddenThreadTagsAtom,
  threadGroupsEnabledAtom: serverEnvironment.threadGroupsEnabledAtom,
});

export const orchestrationEnvironment = createOrchestrationEnvironmentAtoms(connectionAtomRuntime, {
  shellState: environmentShell.stateValueAtom,
});
export const terminalEnvironment = createTerminalEnvironmentAtoms(connectionAtomRuntime);
export const reviewEnvironment = createReviewEnvironmentAtoms(connectionAtomRuntime);
export const gitEnvironment = createGitEnvironmentAtoms(connectionAtomRuntime);

export const workflowCountsAtomFamily = createEnvironmentRpcSubscriptionAtomFamily(
  connectionAtomRuntime,
  {
    label: "farm:workflows:counts",
    tag: WS_METHODS.workflowsCounts,
    idleTtlMs: 30_000,
  },
);

export const workflowNeedsYouCountAtom = Atom.make((get) => {
  let total = 0;
  for (const [envId, config] of get(environmentServerConfigsAtom)) {
    if (!config.settings.workflowsEnabled) continue;
    const res = get(workflowCountsAtomFamily({ environmentId: envId, input: {} }));
    const counts = AsyncResult.getOrElse(res, () => null);
    if (counts) total += counts.needsYou;
  }
  return total;
}).pipe(Atom.withLabel("farm:workflows:needs-you-total"));

export const environmentShellStatusesAtom = Atom.make((get) => {
  const map = new Map<EnvironmentId, EnvironmentShellStatus>();
  for (const envId of get(environmentPresentations.presentationsAtom).keys()) {
    map.set(envId, get(environmentShell.statusAtom(envId)));
  }
  return map as ReadonlyMap<EnvironmentId, EnvironmentShellStatus>;
}).pipe(Atom.withLabel("farm:shell:statuses"));

export const answerSecretRequestCommand = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "farm:secrets:answer-request",
  tag: WS_METHODS.secretsAnswerRequest,
});

export const reportClientActivityCommand = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "farm:server:report-client-activity",
  tag: WS_METHODS.serverReportClientActivity,
});

export const readProjectFileQuery = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "farm:projects:read-file",
  tag: WS_METHODS.projectsReadFile,
  staleTimeMs: 10_000,
  idleTtlMs: 60_000,
});

export const fullThreadDiffQuery = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "farm:orchestration:full-thread-diff",
  tag: ORCHESTRATION_V2_WS_METHODS.getFullThreadDiff,
  staleTimeMs: 10_000,
  idleTtlMs: 60_000,
});

export const searchThreadsCommand = createEnvironmentRpcCommand(connectionAtomRuntime, {
  label: "farm:orchestration:search-threads",
  tag: ORCHESTRATION_V2_WS_METHODS.searchThreads,
});
