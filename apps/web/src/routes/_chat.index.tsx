import { Navigate, createFileRoute } from "@tanstack/react-router";

import { HostedEmptyState } from "../components/HostedEmptyState";
import { useEnvironments } from "../state/environments";

/**
 * Default landing route: enters the Soutii Manor (`/farm`) immediately once a
 * local or remote environment is available, while preserving HostedEmptyState
 * for static web deployments (`soutii.com`) with no connected computer yet.
 */
function ChatIndexRouteView() {
  const { authGateState } = Route.useRouteContext();
  const { environments, isReady } = useEnvironments();

  if (authGateState.status === "hosted-static") {
    if (!isReady) return null;
    if (environments.length === 0) return <HostedEmptyState />;
  }

  return <Navigate to="/farm" replace />;
}

export const Route = createFileRoute("/_chat/")({
  component: ChatIndexRouteView,
});
