import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";

import {
  hideNativeSplashScreen,
  installNativeMobileLifecycle,
  isCapacitorNative,
  isPairingDeepLinkPath,
  minimizeNativeApp,
  syncNativeStatusBar,
} from "~/lib/soutiiNativeMobile";

/** Coordinates Capacitor status bar, splash screen, deep-link routing, and Android back presses. */
export function NativeMobileCoordinator() {
  const router = useRouter();

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to Capacitor native lifecycle events and theme class mutations on mobile shells only
  useEffect(() => {
    if (!isCapacitorNative()) return;

    const applyStatusBar = () => {
      syncNativeStatusBar(document.documentElement.classList.contains("dark"));
    };
    applyStatusBar();
    const splashTimer = window.setTimeout(() => {
      hideNativeSplashScreen();
    }, 80);

    const observer = new MutationObserver(applyStatusBar);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    const disposeLifecycle = installNativeMobileLifecycle({
      onDeepLink: (targetPath) => {
        const destination = `${window.location.origin}${targetPath}`;
        if (isPairingDeepLinkPath(targetPath)) {
          if (window.location.href === destination) return;
          // Reload via location.assign so __root.tsx beforeLoad enters hosted-pairing cleanly.
          window.location.assign(destination);
          return;
        }
        const currentPath =
          window.location.pathname + window.location.search + window.location.hash;
        if (currentPath !== targetPath) {
          router.history.push(targetPath);
        }
      },
      onFallbackBack: (canGoBack) => {
        if (canGoBack && window.history.length > 1) {
          router.history.back();
          return;
        }
        minimizeNativeApp();
      },
    });

    return () => {
      window.clearTimeout(splashTimer);
      observer.disconnect();
      disposeLifecycle();
    };
  }, [router]);

  return null;
}
