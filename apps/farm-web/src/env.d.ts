/// <reference types="vite/client" />
import type { DesktopBridge } from "@t3tools/contracts/ipc";

declare global {
  interface Window {
    desktopBridge?: DesktopBridge;
  }
}
