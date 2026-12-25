import { ChevronDown, ChevronUp, Workflow } from "lucide-react";

import type { FarmTelemetrySummary } from "../farm/farmProjection";
import { openInClassic } from "../ui/ClassicBridge";
import {
  PxBasket,
  PxBell,
  PxMailPR,
  PxSprout,
  PxTerminal,
  PxUsage,
  PxWrench,
} from "../ui/PixelIcons";
import { PixelBadge, PixelButton, PixelTooltip } from "../ui/PixelPrimitives";

export interface BottomDockProps {
  readonly expanded: boolean;
  readonly onToggleExpanded: () => void;
  readonly telemetry: FarmTelemetrySummary;
  readonly canSettleSelected: boolean;
  readonly hasSelectedThread: boolean;
  readonly workflowsEnabled: boolean;
  readonly onOpenPlant: () => void;
  readonly onJumpAttention: () => void;
  readonly onSettleSelected: () => void;
  readonly onOpenTerminalTab: () => void;
}

export function BottomDock(props: BottomDockProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-2 z-20 flex flex-col items-center">
      {!props.expanded ? (
        <button
          type="button"
          onClick={props.onToggleExpanded}
          className="px-wood-bar font-pixel pointer-events-auto flex items-center gap-1.5 border-2 border-[#2e222f] px-3 py-1 text-[11px]"
        >
          <ChevronUp className="h-3.5 w-3.5" />
          <span>工具坞</span>
          {props.telemetry.attentionCount > 0 && (
            <PixelBadge tone="red">{props.telemetry.attentionCount}</PixelBadge>
          )}
        </button>
      ) : (
        <div className="px-frame-wood-dark pointer-events-auto flex flex-wrap items-center gap-1.5 px-2.5 py-1.5">
          <PixelTooltip label="启动新任务线程 (orchestration.launchThread)" position="top">
            <PixelButton variant="green" size="sm" onClick={props.onOpenPlant}>
              <PxSprout size={13} />
              <span>播种任务</span>
            </PixelButton>
          </PixelTooltip>

          <PixelTooltip label="飞镜直达最紧急审批 / 回答 / 密钥请求" position="top">
            <PixelButton
              variant={props.telemetry.attentionCount > 0 ? "red" : "wood"}
              size="sm"
              onClick={props.onJumpAttention}
            >
              <PxBell size={13} />
              <span>处理待办 ({props.telemetry.attentionCount})</span>
            </PixelButton>
          </PixelTooltip>

          <PixelTooltip label="结算当前任务入仓 (thread.settle，支持 5 秒撤销)" position="top">
            <PixelButton
              variant="amber"
              size="sm"
              disabled={!props.canSettleSelected}
              onClick={props.onSettleSelected}
            >
              <PxBasket size={13} />
              <span>收获 / Settle</span>
            </PixelButton>
          </PixelTooltip>

          <PixelTooltip label="打开当前线程的 Ghostty WASM 终端" position="top">
            <PixelButton
              variant="wood"
              size="sm"
              disabled={!props.hasSelectedThread}
              onClick={props.onOpenTerminalTab}
            >
              <PxTerminal size={13} />
              <span>终端</span>
            </PixelButton>
          </PixelTooltip>

          <span className="mx-1 h-5 w-0.5 bg-[#5d2c28]" />

          {/* Capability-gated real T3 domain portals */}
          <PixelTooltip label="邮局：Pull Requests 评审台与 Issues" position="top">
            <PixelButton
              variant="wood"
              size="sm"
              onClick={() => openInClassic({ kind: "pull-requests" })}
            >
              <PxMailPR size={13} />
              <span>PR / Issues</span>
            </PixelButton>
          </PixelTooltip>

          {props.workflowsEnabled && (
            <PixelTooltip label="水车工坊：持久化 Workflows 与定时任务" position="top">
              <PixelButton
                variant="wood"
                size="sm"
                onClick={() => openInClassic({ kind: "workflows" })}
              >
                <Workflow className="h-3.5 w-3.5" />
                <span>Workflows</span>
              </PixelButton>
            </PixelTooltip>
          )}

          <PixelTooltip label="真实 Token 用量与额度池统计" position="top">
            <PixelButton variant="wood" size="sm" onClick={() => openInClassic({ kind: "usage" })}>
              <PxUsage size={13} />
              <span>用量</span>
            </PixelButton>
          </PixelTooltip>

          <PixelTooltip label="农具房：完整 25 项 T3 设置与 Provider 鉴权" position="top">
            <PixelButton
              variant="wood"
              size="sm"
              onClick={() => openInClassic({ kind: "settings", section: "general" })}
            >
              <PxWrench size={13} />
              <span>全部设置</span>
            </PixelButton>
          </PixelTooltip>

          <button
            type="button"
            onClick={props.onToggleExpanded}
            className="ml-1 p-1 text-[#d8c092] hover:text-white"
            aria-label="收起工具坞"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
