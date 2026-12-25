import type {
  EnvironmentProject,
  EnvironmentThreadShell,
} from "@t3tools/client-runtime/state/models";
import { effectiveSnoozed } from "@t3tools/client-runtime/state/thread-settled";
import type { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { useState } from "react";

import { classifyThreadStage, isThreadSettled } from "../farm/farmProjection";
import { PxFolder, PxPlus, PxSearch, PxSprout } from "../ui/PixelIcons";
import { PixelBadge, PixelButton } from "../ui/PixelPrimitives";

export interface LeftFarmDrawerProps {
  readonly open: boolean;
  readonly nowIso: string;
  readonly onClose: () => void;
  readonly projects: ReadonlyArray<EnvironmentProject>;
  readonly threads: ReadonlyArray<EnvironmentThreadShell>;
  readonly selectedThreadKey: string | null;
  readonly onSelectThread: (envId: EnvironmentId, threadId: ThreadId) => void;
  readonly onZoomProject: (envId: EnvironmentId, projectId: ProjectId) => void;
  readonly onOpenPlantModal: (envId?: EnvironmentId, projectId?: ProjectId) => void;
  readonly onAddProjectFolder: () => void;
  readonly onEnsureScratch: () => void;
}

type StageFilter = "all" | "attention" | "working" | "ripe";

function stageBadge(stage: ReturnType<typeof classifyThreadStage>["stage"]) {
  switch (stage) {
    case "user_only":
      return <PixelBadge tone="red">密钥/人工</PixelBadge>;
    case "approval":
      return <PixelBadge tone="amber">待审批</PixelBadge>;
    case "input":
      return <PixelBadge tone="blue">待回答</PixelBadge>;
    case "failed":
      return <PixelBadge tone="red">失败</PixelBadge>;
    case "limited":
      return <PixelBadge tone="blue">限额</PixelBadge>;
    case "ripe":
      return <PixelBadge tone="amber">熟了</PixelBadge>;
    case "working":
    case "starting":
    case "queued":
      return <PixelBadge tone="green">运行中</PixelBadge>;
    default:
      return null;
  }
}

export function LeftFarmDrawer(props: LeftFarmDrawerProps) {
  const [query, setQuery] = useState("");
  const [stageFilter, setStageFilter] = useState<StageFilter>("all");
  const [showSettled, setShowSettled] = useState(false);

  if (!props.open) return null;

  const { nowIso } = props;
  const q = query.trim().toLowerCase();
  const visibleThreads = props.threads.filter((t) => {
    if (
      t.source.archivedAt !== null ||
      t.source.deletedAt !== null ||
      t.source.lineage.relationshipToParent === "subagent"
    ) {
      return false;
    }
    if (
      q !== "" &&
      !t.title.toLowerCase().includes(q) &&
      !(t.branch ?? "").toLowerCase().includes(q)
    ) {
      return false;
    }
    if (stageFilter === "all") return true;
    const { stage } = classifyThreadStage(t);
    if (stageFilter === "attention") {
      return (
        stage === "user_only" || stage === "approval" || stage === "input" || stage === "failed"
      );
    }
    if (stageFilter === "working") {
      return stage === "working" || stage === "starting" || stage === "queued";
    }
    return stage === "ripe";
  });

  const pinned = visibleThreads.filter((t) => t.source.pinnedAt != null);
  const snoozed = visibleThreads.filter(
    (t) => t.source.pinnedAt == null && effectiveSnoozed(t, { now: nowIso }),
  );
  const settled = visibleThreads.filter(
    (t) => t.source.pinnedAt == null && !effectiveSnoozed(t, { now: nowIso }) && isThreadSettled(t),
  );
  const active = visibleThreads.filter(
    (t) =>
      t.source.pinnedAt == null && !effectiveSnoozed(t, { now: nowIso }) && !isThreadSettled(t),
  );

  const projectByKey = new Map(props.projects.map((p) => [`${p.environmentId}:${p.id}`, p]));

  const renderThreadRow = (t: EnvironmentThreadShell) => {
    const key = `${t.environmentId}:${t.id}`;
    const selected = key === props.selectedThreadKey;
    const { stage } = classifyThreadStage(t);
    const proj = projectByKey.get(`${t.environmentId}:${t.projectId}`);
    return (
      <button
        key={key}
        type="button"
        onClick={() => props.onSelectThread(t.environmentId, t.id)}
        className={`flex w-full flex-col gap-0.5 border-b border-[#dcc28c] px-2.5 py-2 text-left transition-colors ${
          selected ? "bg-[#ffe9a8]" : "hover:bg-[#fff5dc]"
        }`}
      >
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate text-xs font-bold text-[#2c1b12]">
            {t.title || "未命名任务"}
          </span>
          {stageBadge(stage)}
        </div>
        <div className="flex items-center gap-1.5 text-[10px] text-[#6c4d39]">
          <span className="truncate">{proj?.title ?? "项目"}</span>
          {t.branch && <span className="truncate font-code opacity-80">· {t.branch}</span>}
          {t.worktreePath && <span className="text-[#2e6535]">[worktree]</span>}
        </div>
      </button>
    );
  };

  return (
    <aside className="px-frame-wood pointer-events-auto absolute bottom-14 left-2.5 top-14 z-30 flex w-72 flex-col overflow-hidden">
      <div className="px-wood-bar flex items-center justify-between px-3 py-2">
        <span className="font-pixel text-[12px]">庄园导航 · {props.projects.length} 块地</span>
        <button
          type="button"
          onClick={props.onClose}
          className="font-pixel px-1 text-xs text-[#fff6df] hover:opacity-75"
          aria-label="收起左侧导航"
        >
          ✕
        </button>
      </div>

      {/* Real actions bar */}
      <div className="flex flex-wrap gap-1.5 border-b-2 border-[#7d4f32] bg-[#efe0bd] p-2">
        <PixelButton variant="green" size="sm" onClick={() => props.onOpenPlantModal()}>
          <PxPlus size={12} />
          <span>播种任务</span>
        </PixelButton>
        <PixelButton variant="default" size="sm" onClick={props.onAddProjectFolder}>
          <PxFolder size={12} />
          <span>添加目录</span>
        </PixelButton>
        <PixelButton
          variant="default"
          size="sm"
          onClick={props.onEnsureScratch}
          title="零 Git 门槛：立即启用托管临时试验田 (No project)"
        >
          <PxSprout size={12} />
          <span>试验田</span>
        </PixelButton>
      </div>

      {/* Inset search + real stage filter strip */}
      <div className="space-y-1.5 border-b border-[#dcc28c] bg-[#f4e5c3] p-2">
        <div className="px-frame-inset flex items-center gap-1.5 px-2 py-1">
          <PxSearch size={12} className="text-[#6c4d39]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="筛选标题或分支..."
            className="select-text-ok w-full bg-transparent text-xs text-[#2c1b12] outline-none"
          />
        </div>
        <div className="flex gap-1">
          {(
            [
              ["all", "全部"],
              ["attention", "需处理"],
              ["working", "运行中"],
              ["ripe", "熟了"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStageFilter(id)}
              className={`font-pixel flex-1 border px-1 py-0.5 text-[10px] ${
                stageFilter === id
                  ? "border-[#2e222f] bg-[#7d4a30] text-[#fff7e2]"
                  : "border-[#b59464] bg-[#fbf3df] text-[#5c3e2c] hover:bg-[#ffe9a8]"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="px-scroll flex-1 overflow-y-auto">
        <div className="border-b-2 border-[#7d4f32] bg-[#efe0bd]/60 px-2.5 py-1.5">
          <div className="font-pixel mb-1 text-[10px] text-[#5c3e2c]">
            地块（项目 · 点击推近微距）
          </div>
          <div className="flex flex-wrap gap-1">
            {props.projects.map((p) => (
              <button
                key={`${p.environmentId}:${p.id}`}
                type="button"
                onClick={() => props.onZoomProject(p.environmentId, p.id)}
                className="border border-[#7d4f32] bg-[#fff8e6] px-1.5 py-0.5 text-[11px] font-medium text-[#2c1b12] hover:bg-[#ffe9a8]"
              >
                {p.title}
              </button>
            ))}
          </div>
        </div>

        {pinned.length > 0 && (
          <div>
            <div className="font-pixel bg-[#d8e8ea] px-2.5 py-1 text-[10px] text-[#1e3a4c]">
              温室 · Pinned ({pinned.length})
            </div>
            {pinned.map(renderThreadRow)}
          </div>
        )}

        <div>
          <div className="font-pixel bg-[#e6d5b2] px-2.5 py-1 text-[10px] text-[#4a2d1f]">
            耕作田 · Active & Working ({active.length})
          </div>
          {active.length === 0 ? (
            <div className="px-3 py-3 text-xs text-[#6c4d39]">
              暂无匹配任务，点击上方「播种任务」开始。
            </div>
          ) : (
            active.map(renderThreadRow)
          )}
        </div>

        {snoozed.length > 0 && (
          <div>
            <div className="font-pixel bg-[#dcebf7] px-2.5 py-1 text-[10px] text-[#1f4970]">
              覆膜床 · Snoozed ({snoozed.length})
            </div>
            {snoozed.map(renderThreadRow)}
          </div>
        )}

        <div>
          <button
            type="button"
            onClick={() => setShowSettled((v) => !v)}
            className="font-pixel flex w-full items-center justify-between bg-[#e2cfa8] px-2.5 py-1 text-[10px] text-[#4a2d1f]"
          >
            <span>谷仓 · Settled ({settled.length})</span>
            <span>{showSettled ? "收起 ▲" : "展开 ▼"}</span>
          </button>
          {showSettled && settled.map(renderThreadRow)}
        </div>
      </div>
    </aside>
  );
}
