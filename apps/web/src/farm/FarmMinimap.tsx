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
    ctx.fillStyle = "#5c6a3c";
    ctx.fillRect(0, 0, MINIMAP_W, MINIMAP_H);

    // Canal strip
    ctx.strokeStyle = "#3c7e8c";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(410 * sx, 0);
    ctx.lineTo(0, 210 * sy);
    ctx.stroke();

    // Courtyard outline
    ctx.strokeStyle = "rgba(218, 222, 212, 0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(300 * sx, 118 * sy);
    ctx.lineTo(465 * sx, 206 * sy);
    ctx.lineTo(320 * sx, 286 * sy);
    ctx.lineTo(155 * sx, 198 * sy);
    ctx.closePath();
    ctx.stroke();

    for (const building of buildings) {
      ctx.fillStyle = "#c8b89c";
      ctx.fillRect(Math.round(building.u * sx) - 3, Math.round(building.v * sy) - 2, 6, 4);
    }

    for (const plot of plots) {
      if (plot.kind === "empty") continue;
      const px = Math.round(plot.anchor.u * sx);
      const py = Math.round(plot.anchor.v * sy);
      ctx.fillStyle =
        plot.stage === "attention"
          ? "#e08434"
          : plot.stage === "wilted"
            ? "#cc4c44"
            : plot.stage === "working"
              ? "#52b8cc"
              : plot.stage === "ripe"
                ? "#e4c254"
                : "#a6b488";
      ctx.fillRect(px - 2, py - 1, 4, 3);
      if (plot.key === selectedPlotKey) {
        ctx.strokeStyle = "#ffffff";
        ctx.strokeRect(px - 3, py - 2, 6, 5);
      }
    }

    if (camera) {
      ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = 1;
      ctx.strokeRect(
        camera.viewLeft * sx,
        camera.viewTop * sy,
        camera.viewWidth * sx,
        camera.viewHeight * sy,
      );
    }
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
    <div className="surface-glass overflow-hidden rounded-lg border border-border/60 p-1 shadow-md">
      <canvas
        ref={canvasRef}
        width={MINIMAP_W}
        height={MINIMAP_H}
        aria-label={gt`Manor minimap`}
        className="block h-22 w-40 cursor-crosshair rounded-md"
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
