import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { FileText, Folder } from "lucide-react";
import { useState } from "react";

import { projectEnvironment, readProjectFileQuery } from "../boot/state";

export function FilesSurface(props: {
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
}) {
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const entriesRes = useAtomValue(
    projectEnvironment.listEntries({
      environmentId: props.environmentId,
      input: { cwd: props.cwd },
    }),
  );

  const entries = AsyncResult.getOrElse(entriesRes, () => null)?.entries ?? [];

  return (
    <div className="flex h-full flex-col">
      <div className="border-b-2 border-[#7d4f32] bg-[#efe0bd] px-3 py-1.5 font-code text-[11px] text-[#3a2414]">
        工作区: {props.cwd} ({entries.length} 项)
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-[190px_1fr]">
        <div className="px-scroll overflow-y-auto border-r-2 border-[#7d4f32] bg-[#fbf3df]">
          {entries.slice(0, 300).map((entry) => {
            const isDir = entry.kind === "directory";
            const active = selectedPath === entry.path;
            return (
              <button
                key={entry.path}
                type="button"
                disabled={isDir}
                onClick={() => setSelectedPath(entry.path)}
                className={`flex w-full items-center gap-1.5 border-b border-[#e8d7b4] px-2 py-1 text-left font-code text-[11px] ${
                  active
                    ? "bg-[#ffe9a8] font-bold"
                    : isDir
                      ? "text-[#6c4d39] opacity-75"
                      : "text-[#2c1b12] hover:bg-[#fff8e6]"
                }`}
              >
                {isDir ? (
                  <Folder className="h-3 w-3 shrink-0 text-[#b98252]" />
                ) : (
                  <FileText className="h-3 w-3 shrink-0 text-[#5c3e2c]" />
                )}
                <span className="truncate">{entry.path}</span>
              </button>
            );
          })}
        </div>

        <div className="min-h-0 overflow-hidden bg-[#181412]">
          {selectedPath ? (
            <FileContentPane
              environmentId={props.environmentId}
              cwd={props.cwd}
              relativePath={selectedPath}
            />
          ) : (
            <div className="p-4 text-xs text-[#d8c092]">从左侧选择任意文件查看内容。</div>
          )}
        </div>
      </div>
    </div>
  );
}

function FileContentPane(props: {
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
  readonly relativePath: string;
}) {
  const res = useAtomValue(
    readProjectFileQuery({
      environmentId: props.environmentId,
      input: { cwd: props.cwd, relativePath: props.relativePath },
    }),
  );

  if (AsyncResult.isInitial(res) || AsyncResult.isWaiting(res)) {
    return <div className="p-3 text-xs text-[#d8c092]">正在读取 {props.relativePath}…</div>;
  }
  if (AsyncResult.isFailure(res)) {
    return <div className="p-3 text-xs text-red-400">读取文件失败或该文件为二进制文件。</div>;
  }

  return (
    <pre className="select-text-ok px-scroll h-full overflow-auto p-3 font-code text-[11px] leading-relaxed text-[#f2e8d5]">
      {res.value.contents}
    </pre>
  );
}
