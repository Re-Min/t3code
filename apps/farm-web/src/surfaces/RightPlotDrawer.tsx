import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { Maximize2, Minimize2, X } from "lucide-react";

import { openInClassic } from "../ui/ClassicBridge";
import { PxChat, PxDiff, PxExternal, PxFolder, PxSubagents, PxTerminal } from "../ui/PixelIcons";
import { PixelTabs, PixelTooltip, type PixelTabItem } from "../ui/PixelPrimitives";
import { DiffSurface } from "./DiffSurface";
import { FilesSurface } from "./FilesSurface";
import { SubagentsSurface } from "./SubagentsSurface";
import { TerminalSurface } from "./TerminalSurface";
import { ThreadConversation } from "./ThreadConversation";

export type RightDrawerTab = "chat" | "diff" | "files" | "terminal" | "subagents";

export interface RightPlotDrawerProps {
  readonly open: boolean;
  readonly focusMode: boolean;
  readonly onToggleFocusMode: () => void;
  readonly onClose: () => void;
  readonly activeTab: RightDrawerTab;
  readonly onChangeTab: (tab: RightDrawerTab) => void;
  readonly environmentId: EnvironmentId | null;
  readonly threadId: ThreadId | null;
  readonly shell: EnvironmentThreadShell | null;
  readonly project: EnvironmentProject | null;
  readonly onSettleWithUndo: (envId: EnvironmentId, threadId: ThreadId) => void;
  readonly onSelectThread: (envId: EnvironmentId, threadId: ThreadId) => void;
}

export function RightPlotDrawer(props: RightPlotDrawerProps) {
  if (!props.open || !props.environmentId || !props.threadId) return null;

  const cwd = props.shell?.worktreePath ?? props.project?.workspaceRoot ?? "";
  const subagentCount = props.shell?.source.runningSubagentCount ?? 0;

  const tabs: ReadonlyArray<PixelTabItem<RightDrawerTab>> = [
    { id: "chat", label: "对话", icon: <PxChat size={12} /> },
    { id: "diff", label: "变更", icon: <PxDiff size={12} /> },
    { id: "files", label: "文件", icon: <PxFolder size={12} /> },
    { id: "terminal", label: "终端", icon: <PxTerminal size={12} /> },
    {
      id: "subagents",
      label: "子任务",
      icon: <PxSubagents size={12} />,
      ...(subagentCount > 0 ? { count: subagentCount } : {}),
    },
  ];

  return (
    <aside
      className={`px-frame-wood pointer-events-auto absolute z-30 flex flex-col overflow-hidden ${
        props.focusMode ? "inset-2.5" : "bottom-14 right-2.5 top-14 w-[min(600px,calc(100vw-24px))]"
      }`}
    >
      {/* Header bar */}
      <div className="px-wood-bar flex items-center justify-between gap-2 px-3 py-2">
        <div className="min-w-0">
          <div className="font-pixel truncate text-[12px]">
            {props.shell?.title || "任务工作台"}
          </div>
          <div className="truncate text-[10px] opacity-85">
            {props.project?.title ?? "项目"}
            {props.shell?.branch ? ` · ${props.shell.branch}` : ""}
            {props.shell?.worktreePath ? " [Worktree]" : ""}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <PixelTooltip label="同源切入 Classic 查看全部 13 种高级表面（Office/PDF/Preview/PR 评审/3D 真机/Pop-out）">
            <button
              type="button"
              onClick={() =>
                openInClassic({
                  kind: "thread",
                  environmentId: props.environmentId!,
                  threadId: props.threadId!,
                })
              }
              className="flex items-center gap-1 border border-[#e69c69]/70 bg-black/25 px-1.5 py-0.5 font-pixel text-[10px] text-[#fff6df] hover:bg-black/40"
            >
              <PxExternal size={11} />
              <span>完整 13 表面</span>
            </button>
          </PixelTooltip>
          <PixelTooltip
            label={props.focusMode ? "退出全屏专注，恢复庄园画布" : "全屏专注模式 (100% IDE 视野)"}
          >
            <button
              type="button"
              onClick={props.onToggleFocusMode}
              className="p-1 text-[#fff6df] hover:opacity-75"
              aria-label={props.focusMode ? "退出全屏专注" : "进入全屏专注"}
            >
              {props.focusMode ? (
                <Minimize2 className="h-3.5 w-3.5" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" />
              )}
            </button>
          </PixelTooltip>
          <button
            type="button"
            onClick={props.onClose}
            className="p-1 text-[#fff6df] hover:opacity-75"
            aria-label="关闭右侧工作台"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bevelled 16-bit Folder Tabs */}
      <PixelTabs tabs={tabs} activeId={props.activeTab} onChange={props.onChangeTab} />

      {/* Surface content */}
      <div className="min-h-0 flex-1 overflow-hidden">
        {props.activeTab === "chat" && (
          <ThreadConversation
            environmentId={props.environmentId}
            threadId={props.threadId}
            shell={props.shell}
            onSettleWithUndo={props.onSettleWithUndo}
            onForkCreated={props.onSelectThread}
          />
        )}
        {props.activeTab === "diff" && (
          <DiffSurface environmentId={props.environmentId} threadId={props.threadId} />
        )}
        {props.activeTab === "files" &&
          (cwd ? (
            <FilesSurface environmentId={props.environmentId} cwd={cwd} />
          ) : (
            <div className="p-4 text-xs text-[#6c4d39]">当前任务尚未关联工作区路径。</div>
          ))}
        {props.activeTab === "terminal" &&
          (cwd ? (
            <TerminalSurface
              environmentId={props.environmentId}
              threadId={props.threadId}
              cwd={cwd}
              worktreePath={props.shell?.worktreePath ?? null}
            />
          ) : (
            <div className="p-4 text-xs text-[#6c4d39]">当前任务尚未关联工作区路径。</div>
          ))}
        {props.activeTab === "subagents" && (
          <SubagentsSurface
            environmentId={props.environmentId}
            rootThreadId={props.threadId}
            onSelectThread={props.onSelectThread}
          />
        )}
      </div>
    </aside>
  );
}
