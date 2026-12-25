import { useGT } from "gt-react";
import { useEffect, useRef } from "react";
import { FARM_LOGICAL_HEIGHT, FARM_LOGICAL_WIDTH } from "./farmSceneMeta";
import type { FarmCameraSnapshot } from "./FarmCanvas25D";
import type { FarmBuildingTelemetry, FarmPlotItem } from "./farmProjection";

interface FarmMinimapProps {
  readonly plots: ReadonlyArray<FarmPlotItem>;
  readonly buildings: ReadonlyArray<FarmBuildingTelemetry>;
  readonly selectedPlotKey: string | null;
  readonly camera: FarmCameraSnapshot | null;
  readonly onPanTo: (u: number, v: number) => void;
}

const MINIMAP_W = 160;
const MINIMAP_H = 90;

export function FarmMinimap({
  plots,
  buildings,
  selectedPlotKey,
  camera,
  onPanTo,
}: FarmMinimapProps) {
  const gt = useGT();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- redraws 2D minimap canvas when plots or camera change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sx = MINIMAP_W / FARM_LOGICAL_WIDTH;
    const sy = MINIMAP_H / FARM_LOGICAL_HEIGHT;

    ctx.clearRect(0, 0, MINIMAP_W, MINIMAP_H);
    ctx.fillStyle = "#6e773e";
    ctx.fillRect(0, 0, MINIMAP_W, MINIMAP_H);

    // Canal strip
    ctx.strokeStyle = "#316e7e";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(410 * sx, 0);
    ctx.lineTo(0, 210 * sy);
    ctx.stroke();

    // Courtyard limestone border
    ctx.strokeStyle = "#d4d0c2";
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
                  : plot.stage === "snoozed" || plot.stage === "settled" || plot.stage === "offline"
                    ? "#949a8e"
                    : "#dcd6be";
      ctx.fillRect(px - 2, py - 1, 4, 3);
      if (plot.key === selectedPlotKey) {
        ctx.strokeStyle = "#fffaf0";
        ctx.lineWidth = 1;
        ctx.strokeRect(px - 3, py - 2, 6, 5);
      }
    }

    if (camera) {
      ctx.strokeStyle = "rgba(248, 244, 230, 0.88)";
      ctx.lineWidth = 1;
      ctx.strokeRect(
        camera.viewLeft * sx,
        camera.viewTop * sy,
        camera.viewWidth * sx,
        camera.viewHeight * sy,
      );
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
  }, [plots, buildings, selectedPlotKey, camera]);

  const panFromClient = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const u = ((clientX - rect.left) / rect.width) * FARM_LOGICAL_WIDTH;
    const v = ((clientY - rect.top) / rect.height) * FARM_LOGICAL_HEIGHT;
    onPanTo(u, v);
  };

  return (
    <div className="farm-map-frame overflow-hidden rounded-md p-1">
      <canvas
        ref={canvasRef}
        width={MINIMAP_W}
        height={MINIMAP_H}
        aria-label={gt`Manor minimap`}
        className="block h-22 w-40 cursor-crosshair rounded-xs"
        onPointerDown={(event) => {
          draggingRef.current = true;
          event.currentTarget.setPointerCapture(event.pointerId);
          panFromClient(event.clientX, event.clientY);
        }}
        onPointerMove={(event) => {
          if (!draggingRef.current) return;
          panFromClient(event.clientX, event.clientY);
        }}
        onPointerUp={(event) => {
          draggingRef.current = false;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
        }}
      />
    </div>
  );
}
