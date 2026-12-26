import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { thrownErrorMessage } from "@t3tools/client-runtime/errors";
import { threadRuntimeCanArchive } from "@t3tools/client-runtime/state/models";
import {
  isAtomCommandInterrupted,
  settlePromise,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { canSnooze } from "@t3tools/client-runtime/state/thread-settled";
import { T, msg, part, plural, useGT, useMessages } from "gt-react";
import {
  ArchiveIcon,
  CheckIcon,
  ClockIcon,
  FolderPlusIcon,
  PinIcon,
  PinOffIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import { requestCustomSnooze } from "~/components/customSnoozeDialogStore";
import { pickSnoozePreset, resolveSnoozePresets } from "~/components/Sidebar.snooze";
import { joinableGroups, openThreadGroupDialog } from "~/components/ThreadGroupDialog";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from "~/components/ui/menu";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { toastManager } from "~/components/ui/toast";
import { useClientSettings } from "~/hooks/useSettings";
import { useThreadActions } from "~/hooks/useThreadActions";
import { readLocalApi } from "~/localApi";
import { useThreadSelectionStore } from "~/threadSelectionStore";

export interface FarmBatchActionBarProps {
  readonly selectedThreads: ReadonlyArray<EnvironmentThreadShell>;
  readonly nowIso: string;
  readonly onClear: () => void;
}

export function FarmBatchActionBar({ selectedThreads, nowIso, onClear }: FarmBatchActionBarProps) {
  const gt = useGT();
  const m = useMessages();
  const threadActions = useThreadActions();
  const timestampFormat = useClientSettings((s) => s.timestampFormat);
  const confirmThreadDelete = useClientSettings((s) => s.confirmThreadDelete);
  const removeFromSelection = useThreadSelectionStore((s) => s.removeFromSelection);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  if (selectedThreads.length === 0) return null;

  const count = selectedThreads.length;
  const settlableThreads = selectedThreads.filter((thread) => thread.settledOverride !== "settled");
  const snoozableThreads = selectedThreads.filter((thread) => canSnooze(thread, { now: nowIso }));
  const pinnedThreads = selectedThreads.filter((thread) => thread.pinnedAt !== null);
  const unpinnedThreads = selectedThreads.filter((thread) => thread.pinnedAt === null);
  const allPinned = pinnedThreads.length === count;
  const archivableThreads = selectedThreads.filter(
    (thread) => threadRuntimeCanArchive(thread.runtime) && (thread.runningSubagentCount ?? 0) === 0,
  );
  const canGroup = joinableGroups(selectedThreads) !== null;

  const primaryEnvId = selectedThreads[0]!.environmentId;
  const snoozePresets = resolveSnoozePresets(new Date(nowIso), timestampFormat, primaryEnvId, m);

  const reportError = (title: string, error: unknown) => {
    toastManager.add({
      type: "error",
      title,
      description: thrownErrorMessage(error, m) ?? undefined,
    });
  };

  const handleBatchSettle = async () => {
    if (settlableThreads.length === 0 || busyAction !== null) return;
    setBusyAction("settle");
    const results = await Promise.all(
      settlableThreads.map((thread) =>
        threadActions.settleThread(scopeThreadRef(thread.environmentId, thread.id)),
      ),
    );
    setBusyAction(null);
    const failed = results.find(
      (result) => result._tag === "Failure" && !isAtomCommandInterrupted(result),
    );
    if (failed && failed._tag === "Failure") {
      reportError(m(msg("Failed to settle threads")), squashAtomCommandFailure(failed));
    }
    onClear();
  };

  const handleBatchSnooze = async (presetId: string) => {
    if (snoozableThreads.length === 0 || busyAction !== null) return;
    const preset =
      presetId === "custom"
        ? await requestCustomSnooze()
        : pickSnoozePreset(snoozePresets, presetId, timestampFormat, primaryEnvId, m);
    if (!preset) return;
    setBusyAction("snooze");
    const results = await Promise.all(
      snoozableThreads.map((thread) =>
        threadActions.snoozeThread(
          scopeThreadRef(thread.environmentId, thread.id),
          preset.snoozedUntil,
        ),
      ),
    );
    setBusyAction(null);
    const failed = results.find(
      (result) => result._tag === "Failure" && !isAtomCommandInterrupted(result),
    );
    if (failed && failed._tag === "Failure") {
      reportError(m(msg("Failed to snooze threads")), squashAtomCommandFailure(failed));
    }
    onClear();
  };

  const handleBatchPinToggle = async () => {
    if (busyAction !== null) return;
    setBusyAction("pin");
    if (allPinned) {
      const confirmationPromise = threadActions.requestThreadsUnpinConfirmation(
        pinnedThreads.length,
      );
      const confirmation = await confirmationPromise;
      if (confirmation._tag === "Failure" || !confirmation.value) {
        setBusyAction(null);
        return;
      }
      for (const thread of pinnedThreads) {
        await threadActions.confirmAndUnpinThread(
          scopeThreadRef(thread.environmentId, thread.id),
          confirmationPromise,
        );
      }
    } else {
      await Promise.all(
        unpinnedThreads.map((thread) =>
          threadActions.pinThread(scopeThreadRef(thread.environmentId, thread.id)),
        ),
      );
    }
    setBusyAction(null);
    onClear();
  };

  const handleBatchGroup = () => {
    openThreadGroupDialog({ kind: "add", threads: [...selectedThreads] });
    onClear();
  };

  const handleBatchArchive = async () => {
    if (archivableThreads.length === 0 || busyAction !== null) return;
    setBusyAction("archive");
    const results = await Promise.all(
      archivableThreads.map((thread) =>
        threadActions.archiveThread(scopeThreadRef(thread.environmentId, thread.id)),
      ),
    );
    setBusyAction(null);
    const failed = results.find(
      (result) => result._tag === "Failure" && !isAtomCommandInterrupted(result),
    );
    if (failed && failed._tag === "Failure") {
      reportError(m(msg("Failed to archive threads")), squashAtomCommandFailure(failed));
    }
    onClear();
  };

  const handleBatchDelete = async () => {
    if (busyAction !== null) return;
    const localApi = readLocalApi();
    if (confirmThreadDelete && localApi) {
      const confirmation = await settlePromise(() =>
        localApi.dialogs.confirm(
          [
            gt`${plural(
              { count },
              {
                one: part`Delete ${{ count }} thread?`,
                other: part`Delete ${{ count }} threads?`,
              },
            )}`,
            gt`${plural(
              { count },
              {
                one: "This permanently clears conversation history for this thread.",
                other: "This permanently clears conversation history for these threads.",
              },
            )}`,
          ].join("\n"),
          { variant: "destructive" },
        ),
      );
      if (confirmation._tag === "Failure" || !confirmation.value) return;
    }

    setBusyAction("delete");
    const deletedKeys: string[] = [];
    let firstError: unknown = null;
    for (const thread of selectedThreads) {
      const ref = scopeThreadRef(thread.environmentId, thread.id);
      const result = await threadActions.deleteThread(ref);
      if (result._tag === "Success") {
        deletedKeys.push(scopedThreadKey(ref));
      } else if (!isAtomCommandInterrupted(result) && firstError === null) {
        firstError = squashAtomCommandFailure(result);
      }
    }
    setBusyAction(null);
    if (deletedKeys.length > 0) {
      removeFromSelection(deletedKeys);
    }
    if (firstError !== null) {
      reportError(m(msg("Failed to delete threads")), firstError);
    } else {
      onClear();
    }
  };

  return (
    <div className="pointer-events-none flex w-full justify-center">
      <div
        role="toolbar"
        aria-label={gt`Batch thread actions`}
        className="pointer-events-auto farm-plaque flex flex-wrap items-center justify-center gap-1 rounded-md px-2 py-1"
      >
        <Badge size="default" variant="info">
          {gt`${plural(
            { count },
            {
              one: part`${{ count }} selected`,
              other: part`${{ count }} selected`,
            },
          )}`}
        </Badge>

        <Button
          size="xs"
          variant="ghost"
          disabled={settlableThreads.length === 0 || busyAction !== null}
          onClick={() => void handleBatchSettle()}
        >
          <CheckIcon />
          <span>
            <T>Settle</T>
          </span>
        </Button>

        <Menu>
          <MenuTrigger
            render={
              <Button
                size="xs"
                variant="ghost"
                disabled={snoozableThreads.length === 0 || busyAction !== null}
              >
                <ClockIcon />
                <span>
                  <T>Snooze</T>
                </span>
              </Button>
            }
          />
          <MenuPopup side="bottom" align="center" width="content">
            {snoozePresets.map((preset) => (
              <MenuItem key={preset.id} onClick={() => void handleBatchSnooze(preset.id)}>
                <span className="flex w-full items-center justify-between gap-4">
                  <span>{preset.label}</span>
                  {preset.whenLabel ? (
                    <span className="text-xs text-muted-foreground">{preset.whenLabel}</span>
                  ) : null}
                </span>
              </MenuItem>
            ))}
            <MenuSeparator />
            <MenuItem onClick={() => void handleBatchSnooze("custom")}>
              <T>Custom…</T>
            </MenuItem>
          </MenuPopup>
        </Menu>

        <Button
          size="xs"
          variant="ghost"
          disabled={busyAction !== null}
          onClick={() => void handleBatchPinToggle()}
        >
          {allPinned ? <PinOffIcon /> : <PinIcon />}
          <span>{allPinned ? <T>Unpin</T> : <T>Pin</T>}</span>
        </Button>

        {canGroup ? (
          <Button
            size="xs"
            variant="ghost"
            disabled={busyAction !== null}
            onClick={handleBatchGroup}
          >
            <FolderPlusIcon />
            <span>
              <T>Group</T>
            </span>
          </Button>
        ) : null}

        <Button
          size="xs"
          variant="ghost"
          disabled={archivableThreads.length === 0 || busyAction !== null}
          onClick={() => void handleBatchArchive()}
        >
          <ArchiveIcon />
          <span>
            <T>Archive</T>
          </span>
        </Button>

        <Button
          size="xs"
          variant="ghost"
          disabled={busyAction !== null}
          onClick={() => void handleBatchDelete()}
        >
          <Trash2Icon className="text-destructive" />
          <span className="text-destructive">
            <T>Delete</T>
          </span>
        </Button>

        <SharedTooltipTrigger
          render={
            <Button
              size="icon-xs"
              variant="ghost"
              aria-label={gt`Clear selection`}
              onClick={onClear}
            >
              <XIcon />
            </Button>
          }
          label={gt`Clear selection (Esc)`}
        />
      </div>
    </div>
  );
}
