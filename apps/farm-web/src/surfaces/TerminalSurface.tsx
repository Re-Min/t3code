import { useAtomMount } from "@effect/atom-react";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import {
  createTerminalSession,
  EMPTY_TERMINAL_BUFFER_STATE,
  INITIAL_TERMINAL_OUTPUT_CURSOR,
  readTerminalOutputUpdate,
  type TerminalOutputCursor,
} from "@t3tools/client-runtime/state/terminal";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { TerminalAttachInput } from "@t3tools/contracts/terminal";
import type { GhosttyColor, GhosttyTheme } from "@t3tools/terminal-ghostty/core";
import { GhosttyTerminalSurface } from "@t3tools/terminal-ghostty/surface";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { useEffect, useMemo, useRef } from "react";

import { appAtomRegistry } from "../boot/atomRegistry";
import { terminalEnvironment } from "../boot/state";

const rgb = (r: number, g: number, b: number): GhosttyColor => ({ r, g, b });

const FARM_GHOSTTY_THEME: GhosttyTheme = {
  background: rgb(26, 20, 18),
  foreground: rgb(244, 235, 214),
  cursor: rgb(255, 216, 77),
  selectionBackground: "rgba(226, 180, 124, 0.35)",
  palette: [
    rgb(36, 25, 22),
    rgb(224, 90, 79),
    rgb(118, 190, 78),
    rgb(242, 193, 78),
    rgb(90, 165, 232),
    rgb(199, 120, 200),
    rgb(92, 198, 198),
    rgb(230, 216, 189),
    rgb(109, 88, 78),
    rgb(244, 136, 122),
    rgb(158, 224, 111),
    rgb(255, 226, 138),
    rgb(138, 199, 247),
    rgb(226, 162, 226),
    rgb(139, 224, 224),
    rgb(255, 249, 236),
  ],
};

export function TerminalSurface(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly cwd: string;
  readonly worktreePath: string | null;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const terminalId = "default";

  const attachInput: TerminalAttachInput = useMemo(
    () => ({
      threadId: props.threadId,
      terminalId,
      cwd: props.cwd,
      ...(props.worktreePath ? { worktreePath: props.worktreePath } : {}),
    }),
    [props.threadId, props.cwd, props.worktreePath],
  );

  const session = useMemo(
    () =>
      createTerminalSession(terminalEnvironment, {
        target: {
          environmentId: props.environmentId,
          threadId: props.threadId,
          terminalId,
        },
        gridSize: { cols: 80, rows: 24 },
        canOperate: () => true,
        onExit: () => {},
      }),
    [props.environmentId, props.threadId],
  );

  const attachDriver = useMemo(
    () =>
      session.driver({
        kind: "attached",
        input: attachInput,
      }),
    [session, attachInput],
  );

  useAtomMount(attachDriver);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    let cancelled = false;
    let surface: GhosttyTerminalSurface | null = null;
    let unsubscribe: (() => void) | null = null;
    let cursor: TerminalOutputCursor = INITIAL_TERMINAL_OUTPUT_CURSOR;

    const attachAtom = terminalEnvironment.attach({
      environmentId: props.environmentId,
      input: attachInput,
    });

    const syncBuffer = (
      targetSurface: GhosttyTerminalSurface,
      result: AsyncResult.AsyncResult<typeof EMPTY_TERMINAL_BUFFER_STATE, unknown>,
    ) => {
      const buffer = AsyncResult.getOrElse(result, () => EMPTY_TERMINAL_BUFFER_STATE);
      if (buffer.version === 0) return;
      const update = readTerminalOutputUpdate(buffer.output, cursor);
      cursor = update.cursor;
      if (update.type === "reset") {
        targetSurface.resetAndWrite(update.data);
      } else if (update.type === "append") {
        targetSurface.write(update.data);
      }
    };

    void GhosttyTerminalSurface.create(mount, {
      theme: FARM_GHOSTTY_THEME,
      visible: true,
      onData: (data) => {
        void runAtomCommand(appAtomRegistry, terminalEnvironment.write, {
          environmentId: props.environmentId,
          input: { threadId: props.threadId, terminalId, data },
        });
      },
      onBinary: (data) => {
        void runAtomCommand(appAtomRegistry, terminalEnvironment.write, {
          environmentId: props.environmentId,
          input: { threadId: props.threadId, terminalId, data },
        });
      },
      onReply: (data) => {
        void runAtomCommand(appAtomRegistry, terminalEnvironment.write, {
          environmentId: props.environmentId,
          input: { threadId: props.threadId, terminalId, data },
        });
      },
      onResize: (cols, rows) => {
        session.reportGridSize({ cols, rows });
      },
      onSelectionChange: () => {},
      beforeKey: () => true,
      onLinkActivate: (text) => {
        if (/^https?:\/\//.test(text)) {
          window.open(text, "_blank", "noopener,noreferrer");
        }
      },
    }).then((created) => {
      if (cancelled) {
        created.dispose();
        return;
      }
      surface = created;
      session.reportGridSize({ cols: created.cols, rows: created.rows });
      // Subscribe directly to AtomRegistry outside React for 60fps zero-re-render PTY throughput
      unsubscribe = appAtomRegistry.subscribe(attachAtom, (result) => syncBuffer(created, result), {
        immediate: true,
      });
    });

    return () => {
      cancelled = true;
      unsubscribe?.();
      surface?.dispose();
    };
  }, [props.environmentId, props.threadId, attachInput, session]);

  return (
    <div className="flex h-full flex-col bg-[#1a1412]">
      <div className="flex items-center justify-between border-b border-[#4a2d1f] bg-[#2a1d17] px-3 py-1 font-code text-[11px] text-[#e6d5b8]">
        <span className="truncate">Ghostty WASM 终端 · {props.worktreePath ?? props.cwd}</span>
        <span className="shrink-0 opacity-70">PTY 实时直连</span>
      </div>
      <div ref={containerRef} className="relative min-h-0 flex-1 overflow-hidden p-1" />
    </div>
  );
}
