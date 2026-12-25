import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import type { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { useState } from "react";

import { openInClassic } from "../ui/ClassicBridge";
import { PixelModal } from "../ui/PixelPrimitives";

export interface CommandPaletteProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly projects: ReadonlyArray<EnvironmentProject>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly onSelectThread: (envId: EnvironmentId, threadId: ThreadId) => void;
  readonly onZoomProject: (envId: EnvironmentId, projectId: ProjectId) => void;
  readonly onOpenPlant: () => void;
  readonly onToggleFocus: () => void;
}

const CLASSIC_SHORTCUTS: ReadonlyArray<{
  readonly label: string;
  readonly keywords: string;
  readonly action: () => void;
}> = [
  {
    label: "打开 Pull Requests 收件箱 (Classic)",
    keywords: "pr pull request review",
    action: () => openInClassic({ kind: "pull-requests" }),
  },
  {
    label: "打开 Issues 追踪 (Classic)",
    keywords: "issue linear jira github",
    action: () => openInClassic({ kind: "issues" }),
  },
  {
    label: "打开持久化 Workflows 工作台 (Classic)",
    keywords: "workflow automation",
    action: () => openInClassic({ kind: "workflows" }),
  },
  {
    label: "打开 Token 用量与额度统计 (Classic)",
    keywords: "usage cost token limit",
    action: () => openInClassic({ kind: "usage" }),
  },
  {
    label: "设置 · Providers 与 Agent 登录 (Classic)",
    keywords: "settings provider claude codex acp",
    action: () => openInClassic({ kind: "settings", section: "providers" }),
  },
  {
    label: "设置 · MCP 服务器与 Skills 工具 (Classic)",
    keywords: "settings mcp tools skills",
    action: () => openInClassic({ kind: "settings", section: "tools" }),
  },
  {
    label: "设置 · 定时任务与 Webhooks (Classic)",
    keywords: "settings schedule cron webhook",
    action: () => openInClassic({ kind: "settings", section: "scheduled-tasks" }),
  },
  {
    label: "设置 · 跨机连接 / SSH / WSL / T3 Connect (Classic)",
    keywords: "settings connection ssh wsl remote",
    action: () => openInClassic({ kind: "settings", section: "connections" }),
  },
  {
    label: "设置 · 诊断与主机资源历史 (Classic)",
    keywords: "settings diagnostics cpu memory",
    action: () => openInClassic({ kind: "settings", section: "diagnostics" }),
  },
];

export function CommandPalette(props: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  if (!props.open) return null;

  const q = query.trim().toLowerCase();
  const matchedThreads = props.threads
    .filter(
      (t) =>
        t.source.archivedAt === null &&
        t.source.deletedAt === null &&
        (q === "" ||
          t.title.toLowerCase().includes(q) ||
          (t.branch ?? "").toLowerCase().includes(q)),
    )
    .slice(0, 12);

  const matchedProjects = props.projects
    .filter(
      (p) =>
        q === "" || p.title.toLowerCase().includes(q) || p.workspaceRoot.toLowerCase().includes(q),
    )
    .slice(0, 8);

  const matchedClassic = CLASSIC_SHORTCUTS.filter(
    (item) => q === "" || item.label.toLowerCase().includes(q) || item.keywords.includes(q),
  );

  return (
    <PixelModal title="全局命令与检索 (Cmd+K)" onClose={props.onClose} widthClass="max-w-2xl">
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="搜索任务、项目、分支，或输入设置 / PR / Workflow / 播种…"
        className="select-text-ok mb-3 w-full border-2 border-[#4a2d1f] bg-[#fffcf4] px-3 py-2 text-xs text-[#2c1b12] outline-none focus:border-[#3888d4]"
        autoFocus
      />

      <div className="space-y-3">
        <div>
          <div className="font-pixel mb-1 text-[10px] font-bold text-[#5c3e2c]">快捷操作</div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                props.onClose();
                props.onOpenPlant();
              }}
              className="border-2 border-[#4a2d1f] bg-[#e9f5dc] px-2.5 py-1 text-xs font-bold hover:bg-[#d4ecc0]"
            >
              + 播种新任务 (launchThread)
            </button>
            <button
              type="button"
              onClick={() => {
                props.onClose();
                props.onToggleFocus();
              }}
              className="border-2 border-[#4a2d1f] bg-[#fff8e6] px-2.5 py-1 text-xs font-bold hover:bg-[#ffe9a8]"
            >
              切换全屏专注模式
            </button>
          </div>
        </div>

        {matchedThreads.length > 0 && (
          <div>
            <div className="font-pixel mb-1 text-[10px] font-bold text-[#5c3e2c]">任务线程</div>
            <div className="divide-y divide-[#e2cfa8] border-2 border-[#7d4f32] bg-[#fffcf4]">
              {matchedThreads.map((t) => (
                <button
                  key={`${t.environmentId}:${t.id}`}
                  type="button"
                  onClick={() => {
                    props.onSelectThread(t.environmentId, t.id);
                    props.onClose();
                  }}
                  className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs hover:bg-[#ffe9a8]"
                >
                  <span className="truncate font-bold text-[#2c1b12]">{t.title || t.id}</span>
                  <span className="ml-2 shrink-0 font-code text-[10px] text-[#6c4d39]">
                    {t.branch ?? "local"}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {matchedProjects.length > 0 && (
          <div>
            <div className="font-pixel mb-1 text-[10px] font-bold text-[#5c3e2c]">项目地块</div>
            <div className="divide-y divide-[#e2cfa8] border-2 border-[#7d4f32] bg-[#fffcf4]">
              {matchedProjects.map((p) => (
                <button
                  key={`${p.environmentId}:${p.id}`}
                  type="button"
                  onClick={() => {
                    props.onZoomProject(p.environmentId, p.id);
                    props.onClose();
                  }}
                  className="flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs hover:bg-[#ffe9a8]"
                >
                  <span className="font-bold text-[#2c1b12]">{p.title}</span>
                  <span className="ml-2 truncate font-code text-[10px] text-[#6c4d39]">
                    {p.workspaceRoot}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {matchedClassic.length > 0 && (
          <div>
            <div className="font-pixel mb-1 text-[10px] font-bold text-[#5c3e2c]">
              完整 T3 专项工作台 & 25 项设置（同源直达）
            </div>
            <div className="divide-y divide-[#e2cfa8] border-2 border-[#7d4f32] bg-[#fffcf4]">
              {matchedClassic.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    props.onClose();
                    item.action();
                  }}
                  className="block w-full px-2.5 py-1.5 text-left text-xs text-[#2c1b12] hover:bg-[#ffe9a8]"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </PixelModal>
  );
}
