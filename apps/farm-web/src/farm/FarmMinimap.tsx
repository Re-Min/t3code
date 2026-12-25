import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";

import type { CropVisualStage } from "./farmProjection";
import type { FarmCameraSnapshot } from "./FarmCanvas";
import { PxMap } from "../ui/PixelIcons";
import { PixelTooltip } from "../ui/PixelPrimitives";

export interface FarmMinimapHandle {
  readonly draw: (snapshot: FarmCameraSnapshot) => void;
}

function stageDotColor(stage: CropVisualStage): string {
  switch (stage) {
    case "user_only":
      return "#ff3b4e";
    case "approval":
      return "#f59e0b";
    case "input":
      return "#38bdf8";
    case "failed":
      return "#b91c1c";
    case "ripe":
      return "#ffd94a";
    case "limited":
      return "#93c5fd";
    case "working":
    case "starting":
    case "queued":
      return "#4ade80";
    case "settled":
      return "#cbb282";
    case "empty":
      return "#9c623e";
    default:
      return "#84d958";
  }
}

function drawMinimapSnapshot(
  canvas: HTMLCanvasElement,
  snap: FarmCameraSnapshot,
  selectedKey: string | null,
): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const W = canvas.width;
  const H = canvas.height;
  ctx.imageSmoothingEnabled = false;

  // Meadow backdrop
  ctx.fillStyle = "#24472c";
  ctx.fillRect(0, 0, W, H);

  const pad = 10;
  const spanX = Math.max(120, snap.worldMaxX - snap.worldMinX);
  const spanY = Math.max(90, snap.worldMaxY - snap.worldMinY);
  const scale = Math.min((W - pad * 2) / spanX, (H - pad * 2) / spanY);
  const midX = (snap.worldMinX + snap.worldMaxX) / 2;
  const midY = (snap.worldMinY + snap.worldMaxY) / 2;
  const toPx = (wx: number, wy: number) =>
    [Math.round(W / 2 + (wx - midX) * scale), Math.round(H / 2 + (wy - midY) * scale)] as const;

  // Manor buildings along top edge
  ctx.fillStyle = "#e69c69";
  for (const b of snap.buildings) {
    const [bx, by] = toPx(b.x, b.y);
    ctx.fillRect(bx - 3, by - 2, 6, 4);
  }

  // Real plots colored 1:1 by T3 stage
  for (const plot of snap.plots) {
    const [pxX, pxY] = toPx(plot.cx, plot.cy);
    ctx.fillStyle = stageDotColor(plot.stage);
    ctx.fillRect(pxX - 3, pxY - 2, 6, 4);
    if (plot.key === selectedKey) {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1;
      ctx.strokeRect(pxX - 4.5, pxY - 3.5, 9, 7);
    }
  }

  // Current live camera viewport box
  const [vl, vt] = toPx(snap.viewLeft, snap.viewTop);
  const [vr, vb] = toPx(snap.viewRight, snap.viewBottom);
  ctx.strokeStyle = "#ffe89e";
  ctx.lineWidth = 1.5;
  ctx.strokeRect(
    Math.max(1, vl),
    Math.max(1, vt),
    Math.max(8, Math.min(W - 2, vr) - Math.max(1, vl)),
    Math.max(8, Math.min(H - 2, vb) - Math.max(1, vt)),
  );
}

export function FarmMinimap(props: {
  readonly plotCount: number;
  readonly selectedPlotKey: string | null;
  readonly leftOffsetPx: number;
  readonly onPanToWorld: (worldX: number, worldY: number) => void;
  readonly minimapRef?: Ref<FarmMinimapHandle>;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [userExpanded, setUserExpanded] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastSnapRef = useRef<FarmCameraSnapshot | null>(null);
  const selectedKeyRef = useRef(props.selectedPlotKey);

  const visible = props.plotCount >= 12 ? !collapsed : props.plotCount >= 4 && userExpanded;

  useImperativeHandle(props.minimapRef, () => ({
    draw: (snap: FarmCameraSnapshot) => {
      lastSnapRef.current = snap;
      if (canvasRef.current) {
        drawMinimapSnapshot(canvasRef.current, snap, selectedKeyRef.current);
      }
    },
  }));

  useEffect(() => {
    selectedKeyRef.current = props.selectedPlotKey;
    if (visible && canvasRef.current && lastSnapRef.current) {
      drawMinimapSnapshot(canvasRef.current, lastSnapRef.current, props.selectedPlotKey);
    }
  }, [visible, props.selectedPlotKey]);

  if (props.plotCount < 4) return null;

  const handlePointer = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    const snap = lastSnapRef.current;
    if (!canvas || !snap) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;
    const pad = 10;
    const spanX = Math.max(120, snap.worldMaxX - snap.worldMinX);
    const spanY = Math.max(90, snap.worldMaxY - snap.worldMinY);
    const scale = Math.min((canvas.width - pad * 2) / spanX, (canvas.height - pad * 2) / spanY);
    const midX = (snap.worldMinX + snap.worldMaxX) / 2;
    const midY = (snap.worldMinY + snap.worldMaxY) / 2;
    const worldX = midX + (x - canvas.width / 2) / scale;
    const worldY = midY + (y - canvas.height / 2) / scale;
    props.onPanToWorld(worldX, worldY);
  };

  return (
    <div
      className="pointer-events-auto absolute bottom-16 z-20 transition-[left] duration-150"
      style={{ left: props.leftOffsetPx + 12 }}
    >
      {!visible ? (
        <PixelTooltip label="展开庄园缩略地图" position="top">
          <button
            type="button"
            onClick={() => {
              setCollapsed(false);
              setUserExpanded(true);
            }}
            className="px-frame-wood-dark font-pixel flex items-center gap-1.5 px-2 py-1 text-[11px] hover:brightness-110"
          >
            <PxMap size={13} />
            <span>小地图 ({props.plotCount})</span>
          </button>
        </PixelTooltip>
      ) : (
        <div className="px-frame-wood-dark overflow-hidden p-1">
          <div className="mb-1 flex items-center justify-between px-1">
            <span className="font-pixel text-[10px] text-[#ffe89e]">
              庄园地图 · {props.plotCount} 块地
            </span>
            <button
              type="button"
              onClick={() => {
                setCollapsed(true);
                setUserExpanded(false);
              }}
              className="font-pixel text-[10px] text-[#d8c092] hover:text-white"
              aria-label="收起小地图"
            >
              ×
            </button>
          </div>
          <canvas
            ref={canvasRef}
            width={160}
            height={104}
            onMouseDown={(e) => handlePointer(e.clientX, e.clientY)}
            onMouseMove={(e) => {
              if (e.buttons === 1) handlePointer(e.clientX, e.clientY);
            }}
            className="pixel-canvas block h-[104px] w-[160px] cursor-crosshair border border-[#5d2c28]"
          />
        </div>
      )}
    </div>
  );
}
