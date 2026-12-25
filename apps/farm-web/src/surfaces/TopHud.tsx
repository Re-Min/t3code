import type { EnvironmentPresentation } from "@t3tools/client-runtime/connection";
import type { EnvironmentShellStatus } from "@t3tools/client-runtime/state/shell";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";

import type {
  FarmGranularityPreference,
  FarmSceneModel,
  FarmZoomLevel,
} from "../farm/farmProjection";
import { openInClassic } from "../ui/ClassicBridge";
import {
  PxBell,
  PxChevronLeft,
  PxCpuGauge,
  PxExternal,
  PxGrid,
  PxLayers,
  PxMenuList,
  PxSearch,
  PxServer,
} from "../ui/PixelIcons";
import { PixelBadge, PixelButton, PixelKeycap, PixelTooltip } from "../ui/PixelPrimitives";

export interface TopHudProps {
  readonly scene: FarmSceneModel;
  readonly presentations: ReadonlyMap<EnvironmentId, EnvironmentPresentation>;
  readonly shellStatusByEnv: ReadonlyMap<EnvironmentId, EnvironmentShellStatus>;
  readonly filterEnvironmentId: EnvironmentId | null;
  readonly onChangeFilterEnvironment: (envId: EnvironmentId | null) => void;
  readonly granularityPreference: FarmGranularityPreference;
  readonly onChangeGranularity: (pref: FarmGranularityPreference) => void;
  readonly zoom: FarmZoomLevel;
  readonly onExitPlotZoom: () => void;
  readonly leftDrawerOpen: boolean;
  readonly onToggleLeftDrawer: () => void;
  readonly onJumpAttention: () => void;
  readonly onOpenCommandPalette: () => void;
}

function transportDotColor(pres: EnvironmentPresentation): string {
  if (pres.connection.phase === "connected") return "bg-[#4ade80]";
  if (pres.serverConfig?.environment.alwaysOn === false) return "bg-[#94a3b8]";
  if (pres.connection.phase === "connecting" || pres.connection.phase === "reconnecting") {
    return "bg-[#facc15]";
  }
  return "bg-[#ef4444]";
}

function shellStatusLabel(status: EnvironmentShellStatus | undefined): string {
  switch (status) {
    case "live":
      return "实时";
    case "synchronizing":
      return "同步中";
    case "cached":
      return "缓存只读";
    default:
      return "等待";
  }
}

export function TopHud(props: TopHudProps) {
  const { scene, presentations, shellStatusByEnv } = props;
  const envList = [...presentations.entries()];
  const { telemetry } = scene;

  return (
    <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center gap-2 p-2.5">
      {/* Left controls: Sidebar drawer toggle + Back from Plot Zoom + Environment Island selector */}
      <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
        <PixelTooltip label="展开/收起左侧导航树" shortcut="⌘B">
          <PixelButton
            variant={props.leftDrawerOpen ? "amber" : "wood"}
            size="sm"
            onClick={props.onToggleLeftDrawer}
          >
            <PxMenuList size={13} />
            <span>庄园清单</span>
          </PixelButton>
        </PixelTooltip>

        {props.zoom.level === "plot" && (
          <PixelButton variant="blue" size="sm" onClick={props.onExitPlotZoom}>
            <PxChevronLeft size={13} />
            <span>返回总览 · {scene.zoomedProjectTitle}</span>
          </PixelButton>
        )}

        {/* Real multi-environment island selector with separate Transport dot & Shell sync badge */}
        <div className="px-frame-wood-dark flex items-center gap-1 px-1.5 py-1">
          <PxServer size={13} className="text-[#e69c69]" />
          <button
            type="button"
            onClick={() => props.onChangeFilterEnvironment(null)}
            className={`font-pixel px-1.5 py-0.5 text-[11px] ${
              props.filterEnvironmentId === null
                ? "bg-[#e69c69] text-[#241510]"
                : "text-[#f6ead0] hover:bg-white/10"
            }`}
          >
            全部机器 ({telemetry.connectedEnvs}/{telemetry.totalEnvs})
          </button>
          {envList.map(([envId, pres]) => {
            const shellStatus = shellStatusByEnv.get(envId);
            const isSelected = props.filterEnvironmentId === envId;
            const sleeping =
              pres.connection.phase !== "connected" &&
              pres.serverConfig?.environment.alwaysOn === false;
            return (
              <PixelTooltip
                key={envId}
                label={`传输: ${pres.connection.phase} | 同步: ${shellStatusLabel(shellStatus)}${
                  sleeping ? " (常离线主机静默)" : ""
                }${pres.connection.error ? ` | 错误: ${pres.connection.error}` : ""}`}
              >
                <button
                  type="button"
                  data-env-id={envId}
                  data-phase={pres.connection.phase}
                  data-shell={shellStatus ?? "none"}
                  data-error={pres.connection.error ?? ""}
                  onClick={() => props.onChangeFilterEnvironment(isSelected ? null : envId)}
                  className={`font-pixel flex items-center gap-1 px-1.5 py-0.5 text-[11px] ${
                    isSelected ? "bg-[#e69c69] text-[#241510]" : "text-[#f6ead0] hover:bg-white/10"
                  }`}
                >
                  <span className={`h-2 w-2 ${transportDotColor(pres)}`} />
                  <span className="max-w-28 truncate">{pres.entry.target.label}</span>
                  <span className="opacity-75">
                    [{sleeping ? "休眠" : shellStatusLabel(shellStatus)}]
                  </span>
                </button>
              </PixelTooltip>
            );
          })}
        </div>
      </div>

      {/* Right real telemetry cluster (ZERO fake coins/weather/levels) */}
      <div className="pointer-events-auto ml-auto flex flex-wrap items-center gap-1.5">
        <div className="px-frame-wood-dark flex items-center gap-2.5 px-2.5 py-1 text-[11px]">
          <span className="font-pixel text-[#87cc5d]">生长 {telemetry.workingCount}</span>
          <span className="font-pixel text-[#ffd94a]">熟了 {telemetry.ripeCount}</span>
          {telemetry.failedCount > 0 && (
            <span className="font-pixel text-[#f87171]">故障 {telemetry.failedCount}</span>
          )}
          {telemetry.limitedCount > 0 && (
            <span className="font-pixel text-[#93c5fd]">限额 {telemetry.limitedCount}</span>
          )}
          <span className="font-pixel text-[#d8c092]">已收 {telemetry.settledCount}</span>
        </div>

        {telemetry.worstPressure !== "none" && (
          <PixelTooltip label="打开主机 CPU / 内存 / 磁盘实时诊断">
            <PixelButton
              variant={telemetry.worstPressure === "severe" ? "red" : "amber"}
              size="sm"
              onClick={() => openInClassic({ kind: "settings", section: "diagnostics" })}
            >
              <PxCpuGauge size={13} />
              <span>主机负荷: {telemetry.worstPressure === "severe" ? "高危" : "偏高"}</span>
            </PixelButton>
          </PixelTooltip>
        )}

        <PixelTooltip label="飞镜跳转到最紧急的待审批 / 回答 / 密钥请求">
          <PixelButton
            variant={telemetry.attentionCount > 0 ? "red" : "wood"}
            size="sm"
            onClick={props.onJumpAttention}
          >
            <PxBell size={13} />
            <span>需处理</span>
            {telemetry.attentionCount > 0 && (
              <PixelBadge tone="amber">{telemetry.attentionCount}</PixelBadge>
            )}
          </PixelButton>
        </PixelTooltip>

        {props.zoom.level === "manor" && (
          <div className="px-frame-wood-dark flex items-center gap-0.5 p-0.5">
            {(
              [
                ["auto", `自动(${scene.resolvedGranularity === "projects" ? "项" : "线"})`],
                ["projects", "按项目"],
                ["threads", "按线程"],
              ] as const
            ).map(([pref, label]) => (
              <button
                key={pref}
                type="button"
                onClick={() => props.onChangeGranularity(pref)}
                className={`font-pixel flex items-center gap-1 px-1.5 py-0.5 text-[10px] ${
                  props.granularityPreference === pref
                    ? "bg-[#e69c69] text-[#241510]"
                    : "text-[#f6ead0] hover:bg-white/10"
                }`}
              >
                {pref === "projects" ? (
                  <PxGrid size={11} />
                ) : pref === "threads" ? (
                  <PxLayers size={11} />
                ) : null}
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}

        <PixelTooltip label="全局搜索任务、项目、分支与 25 项设置" shortcut="⌘K">
          <PixelButton variant="wood" size="sm" onClick={props.onOpenCommandPalette}>
            <PxSearch size={13} />
            <span>搜索</span>
            <PixelKeycap>⌘K</PixelKeycap>
          </PixelButton>
        </PixelTooltip>

        <PixelTooltip label="同源切入原版 T3 Code 完整界面（共享连接与登录态）">
          <PixelButton variant="wood" size="sm" onClick={() => openInClassic({ kind: "home" })}>
            <PxExternal size={13} />
            <span>Classic</span>
          </PixelButton>
        </PixelTooltip>
      </div>
    </header>
  );
}
