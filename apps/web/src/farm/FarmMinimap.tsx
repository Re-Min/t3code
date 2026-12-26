import { useGT } from "gt-react";
import { memo, useEffect, useRef } from "react";
import { FARM_LOGICAL_HEIGHT, FARM_LOGICAL_WIDTH } from "./farmSceneMeta";
import type { FarmCameraSnapshot } from "./FarmCanvas25D";
import type { FarmBuildingTelemetry, FarmPlotItem } from "./farmProjection";

interface FarmMinimapProps {
  readonly plots: ReadonlyArray<FarmPlotItem>;
  readonly buildings: ReadonlyArray<FarmBuildingTelemetry>;
  readonly selectedPlotKey: string | null;
  readonly matchedPlotKeys?: ReadonlySet<string> | null;
  readonly isDarkMode?: boolean;
  readonly cameraSnapshotRef?: React.RefObject<FarmCameraSnapshot | null>;
  readonly cameraListenerRef?: React.MutableRefObject<
    ((snapshot: FarmCameraSnapshot) => void) | null
  >;
  readonly onPanTo: (u: number, v: number) => void;
}

const MINIMAP_W = 160;
const MINIMAP_H = 90;

export const FarmMinimap = memo(function FarmMinimap({
  plots,
  buildings,
  selectedPlotKey,
  matchedPlotKeys,
  isDarkMode = false,
  cameraSnapshotRef,
  cameraListenerRef,
  onPanTo,
}: FarmMinimapProps) {
  const gt = useGT();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);
  const cameraRef = useRef<FarmCameraSnapshot | null>(null);
  const drawRef = useRef<(() => void) | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- redraws 2D minimap canvas when plots or camera change without triggering parent React renders
  useEffect(() => {
    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const camera = cameraRef.current ?? cameraSnapshotRef?.current ?? null;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(MINIMAP_W * dpr);
      const targetH = Math.round(MINIMAP_H * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const sx = MINIMAP_W / FARM_LOGICAL_WIDTH;
      const sy = MINIMAP_H / FARM_LOGICAL_HEIGHT;

      ctx.clearRect(0, 0, MINIMAP_W, MINIMAP_H);
      ctx.fillStyle = isDarkMode ? "#2c3526" : "#6e773e";
      ctx.fillRect(0, 0, MINIMAP_W, MINIMAP_H);

      // Canal strip
      ctx.strokeStyle = isDarkMode ? "#1c4b59" : "#316e7e";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(410 * sx, 0);
      ctx.lineTo(0, 210 * sy);
      ctx.stroke();

      // Courtyard limestone border
      ctx.strokeStyle = isDarkMode ? "#7f8678" : "#d4d0c2";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(300 * sx, 118 * sy);
      ctx.lineTo(465 * sx, 206 * sy);
      ctx.lineTo(320 * sx, 286 * sy);
      ctx.lineTo(155 * sx, 198 * sy);
      ctx.closePath();
      ctx.stroke();

      for (const building of buildings) {
        ctx.fillStyle = "#e6dfcc";
        ctx.fillRect(Math.round(building.u * sx) - 3, Math.round(building.v * sy) - 2, 6, 4);
        ctx.strokeStyle = "#241d22";
        ctx.lineWidth = 0.75;
        ctx.strokeRect(Math.round(building.u * sx) - 3, Math.round(building.v * sy) - 2, 6, 4);
      }

      for (const plot of plots) {
        if (plot.kind === "empty") continue;
        const px = Math.round(plot.anchor.u * sx);
        const py = Math.round(plot.anchor.v * sy);
        const dimmed = matchedPlotKeys != null && !matchedPlotKeys.has(plot.key);
        ctx.save();
        if (dimmed) ctx.globalAlpha = 0.3;
        ctx.fillStyle =
          plot.stage === "approval" ||
          plot.stage === "action" ||
          plot.stage === "input" ||
          plot.stage === "request" ||
          plot.stage === "plan"
            ? "#d48434"
            : plot.stage === "failed"
              ? "#b8443c"
              : plot.stage === "limited"
                ? "#cfa03c"
                : plot.stage === "working" || plot.stage === "preparing" || plot.stage === "waiting"
                  ? "#4fa8ba"
                  : plot.stage === "ripe_unseen" || plot.stage === "woke"
                    ? "#e4c254"
                    : plot.stage === "snoozed" ||
                        plot.stage === "settled" ||
                        plot.stage === "offline"
                      ? "#949a8e"
                      : plot.kind === "draft"
                        ? "#f0d494"
                        : "#ebe5cf";
        ctx.fillRect(px - 2, py - 1, 4, 3);
        if (plot.key === selectedPlotKey) {
          ctx.strokeStyle = "#fffaf0";
          ctx.lineWidth = 1;
          ctx.strokeRect(px - 3, py - 2, 6, 5);
        }
        ctx.restore();
      }

      if (camera) {
        const x1 = Math.max(1, Math.min(MINIMAP_W - 2, camera.viewLeft * sx));
        const y1 = Math.max(1, Math.min(MINIMAP_H - 2, camera.viewTop * sy));
        const x2 = Math.max(
          x1 + 2,
          Math.min(MINIMAP_W - 1, (camera.viewLeft + camera.viewWidth) * sx),
        );
        const y2 = Math.max(
          y1 + 2,
          Math.min(MINIMAP_H - 1, (camera.viewTop + camera.viewHeight) * sy),
        );
        ctx.strokeStyle = "rgba(248, 244, 230, 0.92)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
      }

      // Tiny cartographer compass N badge in top-right corner
      ctx.fillStyle = "rgba(36, 29, 34, 0.78)";
      ctx.fillRect(MINIMAP_W - 15, 3, 12, 12);
      ctx.font = "bold 8px ui-monospace, SFMono-Regular, Menlo, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#141014";
      ctx.fillText("N", MINIMAP_W - 8, 10.5);
      ctx.fillStyle = "#f8f4e6";
      ctx.fillText("N", MINIMAP_W - 9, 9.5);
    };

    drawRef.current = draw;
    draw();
  }, [plots, buildings, selectedPlotKey, matchedPlotKeys, isDarkMode, cameraSnapshotRef]);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes imperatively to camera viewport updates
  useEffect(() => {
    if (!cameraListenerRef) return;
    cameraListenerRef.current = (snapshot) => {
      cameraRef.current = snapshot;
      drawRef.current?.();
    };
    return () => {
      cameraListenerRef.current = null;
    };
  }, [cameraListenerRef]);

  const panFromClient = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const u = ((clientX - rect.left) / rect.width) * FARM_LOGICAL_WIDTH;
    const v = ((clientY - rect.top) / rect.height) * FARM_LOGICAL_HEIGHT;
    onPanTo(u, v);
  };

  const stopDragging = (element: HTMLCanvasElement, pointerId?: number) => {
    draggingRef.current = false;
    if (pointerId !== undefined && element.hasPointerCapture(pointerId)) {
      element.releasePointerCapture(pointerId);
    }
  };

  return (
    <div className="farm-map-frame overflow-hidden rounded-md p-1">
      <canvas
        ref={canvasRef}
        width={MINIMAP_W}
        height={MINIMAP_H}
        aria-label={gt`Manor minimap`}
        className="block aspect-video w-40 cursor-crosshair rounded-xs"
        onPointerDown={(event) => {
          draggingRef.current = true;
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {}
          panFromClient(event.clientX, event.clientY);
        }}
        onPointerMove={(event) => {
          if (!draggingRef.current) return;
          if (event.buttons === 0) {
            stopDragging(event.currentTarget, event.pointerId);
            return;
          }
          panFromClient(event.clientX, event.clientY);
        }}
        onPointerUp={(event) => {
          stopDragging(event.currentTarget, event.pointerId);
        }}
        onPointerCancel={(event) => {
          stopDragging(event.currentTarget, event.pointerId);
        }}
        onLostPointerCapture={(event) => {
          stopDragging(event.currentTarget);
        }}
      />
    </div>
  );
});
