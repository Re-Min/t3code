import { useAtomMount, useAtomValue } from "@effect/atom-react";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { Square } from "lucide-react";

import { appAtomRegistry } from "../boot/atomRegistry";
import { environmentThreadShells, threadEnvironment, threadFamilies } from "../boot/state";
import { PixelBadge, PixelButton } from "../ui/PixelPrimitives";

export function SubagentsSurface(props: {
  readonly environmentId: EnvironmentId;
  readonly rootThreadId: ThreadId;
  readonly onSelectThread: (envId: EnvironmentId, threadId: ThreadId) => void;
}) {
  useAtomMount(threadFamilies.mountAtom(props.environmentId, props.rootThreadId));

  const children = useAtomValue(
    environmentThreadShells.descendantSubagentsAtom({
      environmentId: props.environmentId,
      threadId: props.rootThreadId,
    }),
  );

  return (
    <div className="px-scroll h-full space-y-2 overflow-y-auto bg-[#fbf3df] p-3">
      <div className="font-pixel text-xs font-bold text-[#4a2d1f]">
        伴生子任务 / Subagents ({children.length})
      </div>
      {children.length === 0 ? (
        <div className="text-xs text-[#6c4d39]">当前任务尚未派发子 Agent。</div>
      ) : (
        children.map((child) => {
          const running =
            child.status === "running" ||
            child.status === "starting" ||
            child.status === "preparing" ||
            child.status === "queued";
          const failed = child.status === "failed";
          const hasApproval =
            child.pendingRuntimeRequest !== null &&
            child.pendingRuntimeRequest.kind !== "auth_refresh";
          return (
            <div
              key={child.id}
              className="flex items-center justify-between gap-2 border-2 border-[#7d4f32] bg-[#fffaf0] p-2.5"
            >
              <button
                type="button"
                onClick={() => props.onSelectThread(props.environmentId, child.id)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="truncate text-xs font-bold text-[#2c1b12]">
                  {child.title || child.id}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-[#6c4d39]">
                  <PixelBadge
                    tone={hasApproval ? "amber" : running ? "green" : failed ? "red" : "neutral"}
                  >
                    {hasApproval ? "待审批/输入" : child.status}
                  </PixelBadge>
                  {child.branch && <span className="font-code">{child.branch}</span>}
                </div>
              </button>
              {running && (
                <PixelButton
                  variant="red"
                  size="sm"
                  onClick={() =>
                    void runAtomCommand(appAtomRegistry, threadEnvironment.interruptTurn, {
                      environmentId: props.environmentId,
                      input: { threadId: child.id },
                    })
                  }
                >
                  <Square className="h-3 w-3" />
                  <span>停止</span>
                </PixelButton>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
