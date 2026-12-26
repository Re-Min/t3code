import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { useMatches } from "@tanstack/react-router";
import { useState } from "react";

import {
  getAppModalReturnThreadTarget,
  isAppModalPage,
  isAppModalReturnFarm,
} from "../components/sidebar/mainAppLocation";
import type { ThreadRouteTarget } from "../threadRoutes";
import { useThreadRouteTarget } from "./useThreadRouteTarget";

function threadRouteTargetKey(target: ThreadRouteTarget | null) {
  if (!target) return null;
  return target.kind === "server" ? scopedThreadKey(target.threadRef) : target.draftId;
}

/** Settings and Usage render over the thread or Manor that opened them. */
export function useShownThreadRouteTarget() {
  const routeTarget = useThreadRouteTarget();
  // Read matches, not location, so this agrees with the params useThreadRouteTarget reads.
  const modalOpen = useMatches({
    select: (matches) => matches.some((match) => isAppModalPage(match.pathname)),
  });
  const routeIsFarm = useMatches({
    select: (matches) => matches.some((match) => /^\/farm\/?$/.test(match.pathname)),
  });
  const [backgroundTarget, setBackgroundTarget] = useState(() =>
    modalOpen ? getAppModalReturnThreadTarget() : routeTarget,
  );
  const [backgroundFarm, setBackgroundFarm] = useState(() =>
    modalOpen ? isAppModalReturnFarm() : routeIsFarm,
  );
  if (!modalOpen && threadRouteTargetKey(backgroundTarget) !== threadRouteTargetKey(routeTarget)) {
    setBackgroundTarget(routeTarget);
  }
  if (!modalOpen && backgroundFarm !== routeIsFarm) {
    setBackgroundFarm(routeIsFarm);
  }
  return {
    shownTarget: modalOpen ? backgroundTarget : routeTarget,
    shownFarm: modalOpen ? backgroundFarm : routeIsFarm,
    modalOpen,
  };
}
