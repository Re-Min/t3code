import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import * as AsyncResult from "effect/reactivity/AsyncResult";

import { environmentThreadDetails, fullThreadDiffQuery } from "../boot/state";

export function DiffSurface(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
}) {
  const checkpoints = useAtomValue(
    environmentThreadDetails.checkpointSummariesAtom({
      environmentId: props.environmentId,
      threadId: props.threadId,
    }),
  );
  const checkpointCount = checkpoints.at(-1)?.checkpointTurnCount ?? checkpoints.length;

  if (checkpointCount === 0) {
    return (
      <div className="p-4 text-xs text-[#6c4d39]">
        当前线程暂无可对比的 Checkpoint 变更（普通文件夹或尚未产生文件修改检查点）。
      </div>
    );
  }

  return (
    <DiffContent
      environmentId={props.environmentId}
      threadId={props.threadId}
      toTurnCount={checkpointCount}
    />
  );
}

function DiffContent(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly toTurnCount: number;
}) {
  const result = useAtomValue(
    fullThreadDiffQuery({
      environmentId: props.environmentId,
      input: { threadId: props.threadId, toTurnCount: props.toTurnCount },
    }),
  );

  if (AsyncResult.isInitial(result) || AsyncResult.isWaiting(result)) {
    return <div className="p-4 text-xs text-[#6c4d39]">正在读取线程完整 Checkpoint Diff…</div>;
  }
  if (AsyncResult.isFailure(result)) {
    return (
      <div className="m-3 border-2 border-[#b91c1c] bg-[#fef2f2] p-3 text-xs text-[#991b1b]">
        无法加载 Diff（非 Git 项目或尚无检查点变更）。
      </div>
    );
  }

  const diff = result.value.diff;
  if (!diff.trim()) {
    return <div className="p-4 text-xs text-[#6c4d39]">当前线程暂无工作区文件改动。</div>;
  }

  const lines = diff.split("\n");
  let additions = 0;
  let deletions = 0;
  for (const line of lines) {
    if (line.startsWith("+") && !line.startsWith("+++")) additions++;
    else if (line.startsWith("-") && !line.startsWith("---")) deletions++;
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b-2 border-[#7d4f32] bg-[#efe0bd] px-3 py-1.5 font-code text-xs">
        <span className="font-bold text-[#2c1b12]">
          Checkpoint 全量变更 ({props.toTurnCount} 轮)
        </span>
        <span className="font-bold text-[#2e6535]">+{additions}</span>
        <span className="font-bold text-[#b91c1c]">-{deletions}</span>
      </div>
      <pre className="select-text-ok px-scroll flex-1 overflow-auto bg-[#161312] p-3 font-code text-[11px] leading-relaxed">
        {lines.map((line, lineNumber) => {
          const lineKey = `${lineNumber + 1}:${line.slice(0, 24)}`;
          const cls =
            line.startsWith("+++") || line.startsWith("---") || line.startsWith("diff --git")
              ? "text-amber-300 font-bold"
              : line.startsWith("@@")
                ? "text-sky-300"
                : line.startsWith("+")
                  ? "bg-emerald-950/60 text-emerald-300"
                  : line.startsWith("-")
                    ? "bg-red-950/60 text-red-300"
                    : "text-neutral-300";
          return (
            <div key={lineKey} className={cls}>
              {line || " "}
            </div>
          );
        })}
      </pre>
    </div>
  );
}
