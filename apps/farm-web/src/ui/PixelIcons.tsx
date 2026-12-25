import type { ReactNode } from "react";

interface PxIconProps {
  readonly size?: number;
  readonly className?: string;
}

function PxSvg(props: PxIconProps & { readonly children: ReactNode }) {
  const s = props.size ?? 14;
  return (
    <svg
      width={s}
      height={s}
      viewBox="0 0 16 16"
      fill="currentColor"
      shapeRendering="crispEdges"
      className={`inline-block shrink-0 ${props.className ?? ""}`}
      aria-hidden="true"
    >
      {props.children}
    </svg>
  );
}

export function PxMenuList(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="2" y="3" width="2" height="2" />
      <rect x="6" y="3" width="8" height="2" />
      <rect x="2" y="7" width="2" height="2" />
      <rect x="6" y="7" width="8" height="2" />
      <rect x="2" y="11" width="2" height="2" />
      <rect x="6" y="11" width="8" height="2" />
    </PxSvg>
  );
}

export function PxSprout(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="7" y="7" width="2" height="6" />
      <rect x="3" y="4" width="4" height="3" />
      <rect x="4" y="3" width="3" height="1" />
      <rect x="9" y="3" width="4" height="3" />
      <rect x="9" y="2" width="3" height="1" />
      <rect x="3" y="13" width="10" height="2" />
    </PxSvg>
  );
}

export function PxBell(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="7" y="1" width="2" height="2" />
      <rect x="5" y="3" width="6" height="2" />
      <rect x="4" y="5" width="8" height="5" />
      <rect x="2" y="10" width="12" height="2" />
      <rect x="6" y="13" width="4" height="2" />
    </PxSvg>
  );
}

export function PxBasket(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="5" y="2" width="6" height="2" />
      <rect x="4" y="4" width="2" height="3" />
      <rect x="10" y="4" width="2" height="3" />
      <rect x="2" y="7" width="12" height="2" />
      <rect x="3" y="9" width="10" height="5" />
      <rect x="5" y="10" width="2" height="3" fill="rgba(0,0,0,0.22)" />
      <rect x="9" y="10" width="2" height="3" fill="rgba(0,0,0,0.22)" />
    </PxSvg>
  );
}

export function PxTerminal(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="1" y="2" width="14" height="2" />
      <rect x="1" y="12" width="14" height="2" />
      <rect x="1" y="4" width="2" height="8" />
      <rect x="13" y="4" width="2" height="8" />
      <rect x="4" y="6" width="2" height="1" />
      <rect x="5" y="7" width="2" height="2" />
      <rect x="4" y="9" width="2" height="1" />
      <rect x="8" y="9" width="4" height="2" />
    </PxSvg>
  );
}

export function PxMailPR(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="3" y="2" width="3" height="3" />
      <rect x="4" y="5" width="1" height="6" />
      <rect x="3" y="11" width="3" height="3" />
      <rect x="10" y="11" width="3" height="3" />
      <rect x="11" y="6" width="1" height="5" />
      <rect x="8" y="4" width="4" height="2" />
      <rect x="8" y="3" width="2" height="1" />
    </PxSvg>
  );
}

export function PxUsage(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="2" y="12" width="12" height="2" />
      <rect x="3" y="8" width="2" height="4" />
      <rect x="7" y="5" width="2" height="7" />
      <rect x="11" y="3" width="2" height="9" />
    </PxSvg>
  );
}

export function PxWrench(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="9" y="2" width="4" height="2" />
      <rect x="11" y="4" width="3" height="3" />
      <rect x="8" y="5" width="3" height="3" />
      <rect x="6" y="7" width="3" height="3" />
      <rect x="4" y="9" width="3" height="3" />
      <rect x="2" y="11" width="3" height="3" />
    </PxSvg>
  );
}

export function PxServer(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="2" y="2" width="12" height="5" />
      <rect x="4" y="4" width="2" height="1" fill="#2b1c17" />
      <rect x="2" y="9" width="12" height="5" />
      <rect x="4" y="11" width="2" height="1" fill="#2b1c17" />
    </PxSvg>
  );
}

export function PxCpuGauge(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="4" y="4" width="8" height="8" />
      <rect x="6" y="6" width="4" height="4" fill="rgba(0,0,0,0.3)" />
      <rect x="5" y="1" width="2" height="2" />
      <rect x="9" y="1" width="2" height="2" />
      <rect x="5" y="13" width="2" height="2" />
      <rect x="9" y="13" width="2" height="2" />
      <rect x="1" y="5" width="2" height="2" />
      <rect x="1" y="9" width="2" height="2" />
      <rect x="13" y="5" width="2" height="2" />
      <rect x="13" y="9" width="2" height="2" />
    </PxSvg>
  );
}

export function PxSearch(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="4" y="2" width="5" height="2" />
      <rect x="2" y="4" width="2" height="5" />
      <rect x="9" y="4" width="2" height="5" />
      <rect x="4" y="9" width="5" height="2" />
      <rect x="10" y="10" width="2" height="2" />
      <rect x="12" y="12" width="2" height="2" />
    </PxSvg>
  );
}

export function PxExternal(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="8" y="2" width="6" height="2" />
      <rect x="12" y="4" width="2" height="4" />
      <rect x="9" y="5" width="2" height="2" />
      <rect x="7" y="7" width="2" height="2" />
      <rect x="2" y="4" width="4" height="2" />
      <rect x="2" y="6" width="2" height="8" />
      <rect x="4" y="12" width="8" height="2" />
      <rect x="10" y="10" width="2" height="2" />
    </PxSvg>
  );
}

export function PxFitCompass(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="2" y="2" width="4" height="2" />
      <rect x="2" y="4" width="2" height="2" />
      <rect x="10" y="2" width="4" height="2" />
      <rect x="12" y="4" width="2" height="2" />
      <rect x="2" y="12" width="4" height="2" />
      <rect x="2" y="10" width="2" height="2" />
      <rect x="10" y="12" width="4" height="2" />
      <rect x="12" y="10" width="2" height="2" />
      <rect x="6" y="6" width="4" height="4" />
    </PxSvg>
  );
}

export function PxChat(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="2" y="2" width="12" height="9" />
      <rect x="4" y="11" width="3" height="2" />
      <rect x="4" y="13" width="2" height="1" />
      <rect x="4" y="5" width="8" height="1" fill="rgba(0,0,0,0.22)" />
      <rect x="4" y="8" width="5" height="1" fill="rgba(0,0,0,0.22)" />
    </PxSvg>
  );
}

export function PxDiff(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="2" y="2" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" />
      <rect x="7" y="4" width="2" height="4" />
      <rect x="6" y="5" width="4" height="2" />
      <rect x="5" y="10" width="6" height="2" />
    </PxSvg>
  );
}

export function PxFolder(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="1" y="3" width="6" height="2" />
      <rect x="1" y="5" width="14" height="9" />
      <rect x="2" y="6" width="12" height="1" fill="rgba(255,255,255,0.25)" />
    </PxSvg>
  );
}

export function PxSubagents(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="6" y="2" width="4" height="4" />
      <rect x="4" y="7" width="8" height="3" />
      <rect x="2" y="11" width="4" height="3" />
      <rect x="10" y="11" width="4" height="3" />
    </PxSvg>
  );
}

export function PxGrid(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="2" y="2" width="5" height="5" />
      <rect x="9" y="2" width="5" height="5" />
      <rect x="2" y="9" width="5" height="5" />
      <rect x="9" y="9" width="5" height="5" />
    </PxSvg>
  );
}

export function PxLayers(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="3" y="3" width="10" height="3" />
      <rect x="2" y="7" width="12" height="2" />
      <rect x="1" y="11" width="14" height="2" />
    </PxSvg>
  );
}

export function PxMap(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="1" y="3" width="4" height="10" />
      <rect x="6" y="2" width="4" height="10" />
      <rect x="11" y="4" width="4" height="10" />
    </PxSvg>
  );
}

export function PxPlus(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="7" y="3" width="2" height="10" />
      <rect x="3" y="7" width="10" height="2" />
    </PxSvg>
  );
}

export function PxChevronLeft(p: PxIconProps) {
  return (
    <PxSvg {...p}>
      <rect x="9" y="3" width="2" height="2" />
      <rect x="7" y="5" width="2" height="2" />
      <rect x="5" y="7" width="2" height="2" />
      <rect x="7" y="9" width="2" height="2" />
      <rect x="9" y="11" width="2" height="2" />
    </PxSvg>
  );
}
