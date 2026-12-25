import { useState, type FormEvent } from "react";

import { redeemPairingToken, resolvePrimaryEndpoints } from "../boot/primaryAuth";
import { PixelButton, PixelPanel } from "../ui/PixelPrimitives";

export function PairingScreen(props: {
  readonly initialError?: string;
  readonly onAuthenticated: () => void;
}) {
  const [token, setToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(props.initialError ?? null);
  const endpoints = resolvePrimaryEndpoints();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const result = await redeemPairingToken(token);
    setSubmitting(false);
    if (result.ok) {
      props.onAuthenticated();
    } else {
      setError(result.error ?? "配对失败");
    }
  };

  return (
    <div className="flex h-full w-full items-center justify-center bg-[#2f5d38] p-6">
      <PixelPanel className="w-full max-w-md p-5">
        <h1 className="font-pixel text-lg font-bold text-[#2c1b12]">连接到 T3 服务端</h1>
        <p className="mt-2 text-xs leading-relaxed text-[#5c3e2c]">
          桌面端通过 <code>View → Use Custom Frontend…</code>{" "}
          加载时会自动免配对认证；浏览器直接访问需输入 T3 服务端启动日志中打印的配对令牌（或通过带{" "}
          <code>?token=</code> 的链接打开）。
        </p>

        {endpoints && (
          <div className="mt-3 border-2 border-[#7d4f32] bg-[#efe0bd] px-2.5 py-1.5 font-code text-[11px] text-[#3a2414]">
            目标服务：{endpoints.httpBaseUrl}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-3">
          <label className="flex flex-col gap-1">
            <span className="font-pixel text-xs font-bold">配对令牌 (Pairing Token)</span>
            <input
              type="password"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="粘贴服务端启动时输出的 token"
              className="select-text-ok border-2 border-[#4a2d1f] bg-[#fff9ea] px-2.5 py-2 font-code text-xs text-[#2c1b12] outline-none focus:border-[#3888d4]"
              autoFocus
            />
          </label>

          {error && (
            <div className="border-2 border-[#b91c1c] bg-[#fef2f2] px-2.5 py-2 text-xs text-[#991b1b]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <PixelButton type="submit" variant="green" disabled={submitting || !token.trim()}>
              {submitting ? "验证中..." : "配对并进入庄园"}
            </PixelButton>
          </div>
        </form>
      </PixelPanel>
    </div>
  );
}
