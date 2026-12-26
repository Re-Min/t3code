import { Navigate, createFileRoute } from "@tanstack/react-router";

import { HostedEmptyState } from "../components/HostedEmptyState";
import { isCapacitorNative } from "../lib/soutiiNativeMobile";
import { useEnvironments } from "../state/environments";

/**
 * Default landing route: enters the Soutii Manor (`/farm`) immediately on desktop,
 * native mobile shells (where Manor surfaces its own inline pairing bar), and connected
 * web sessions; preserves HostedEmptyState on static web (`soutii.com`) before pairing.
 */
function ChatIndexRouteView() {
  const { authGateState } = Route.useRouteContext();
  const { environments, isReady } = useEnvironments();

  if (authGateState.status === "hosted-static" && !isCapacitorNative()) {
    if (!isReady) return null;
    if (environments.length === 0) return <HostedEmptyState />;
  }

  return <Navigate to="/farm" replace />;
}

export const Route = createFileRoute("/_chat/")({
  component: ChatIndexRouteView,
});
