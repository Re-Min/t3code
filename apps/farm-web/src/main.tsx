import "./boot/i18n";
import { Component, useEffect, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";

import { FarmAtomRegistryProvider } from "./boot/atomRegistry";
import { restoreBundledClassicFrontend } from "./boot/desktopBridge";
import { resolveInitialAuthGate, type AuthGateStatus } from "./boot/primaryAuth";
import "./index.css";
import { FarmApp } from "./surfaces/FarmApp";
import { PairingScreen } from "./surfaces/PairingScreen";
import { PixelButton, PixelPanel } from "./ui/PixelPrimitives";

class RootErrorBoundary extends Component<
  { readonly children: ReactNode },
  { readonly error: Error | null }
> {
  override state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override render() {
    if (this.state.error) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#2b1a14] p-6">
          <PixelPanel className="max-w-lg p-5">
            <h2 className="font-pixel text-base font-bold text-[#991b1b]">前端运行时异常</h2>
            <pre className="select-text-ok mt-2 max-h-48 overflow-auto border border-[#b91c1c] bg-[#fef2f2] p-2 font-code text-[11px] text-[#7f1d1d]">
              {this.state.error.message}
            </pre>
            <div className="mt-3 flex gap-2">
              <PixelButton variant="green" onClick={() => window.location.reload()}>
                重新加载
              </PixelButton>
              <PixelButton variant="amber" onClick={() => void restoreBundledClassicFrontend()}>
                恢复内置原版 T3 前端
              </PixelButton>
            </div>
          </PixelPanel>
        </div>
      );
    }
    return this.props.children;
  }
}

function FarmRoot() {
  const [auth, setAuth] = useState<AuthGateStatus>({ status: "checking" });

  useEffect(() => {
    void resolveInitialAuthGate().then(setAuth);
  }, []);

  if (auth.status === "checking") {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[#2f5d38]">
        <PixelPanel className="px-6 py-4 font-pixel text-xs">
          正在连接 T3 服务端并校验会话…
        </PixelPanel>
      </div>
    );
  }

  if (auth.status === "pairing-required") {
    return (
      <PairingScreen
        {...(auth.error !== undefined ? { initialError: auth.error } : {})}
        onAuthenticated={() => setAuth({ status: "authenticated" })}
      />
    );
  }

  return (
    <FarmAtomRegistryProvider>
      <FarmApp />
    </FarmAtomRegistryProvider>
  );
}

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(
    <RootErrorBoundary>
      <FarmRoot />
    </RootErrorBoundary>,
  );
}
