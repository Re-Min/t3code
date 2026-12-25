// Top-level same-origin bridge to classic.html (iframes lack desktopBridge due to nodeIntegrationInSubFrames: false).

export type ClassicRouteTarget =
  | { readonly kind: "home" }
  | { readonly kind: "thread"; readonly environmentId: string; readonly threadId: string }
  | { readonly kind: "pull-requests" }
  | { readonly kind: "issues" }
  | { readonly kind: "workflows" }
  | { readonly kind: "usage" }
  | { readonly kind: "settings"; readonly section?: string };

export function buildClassicHashPath(target: ClassicRouteTarget): string {
  switch (target.kind) {
    case "home":
      return "/";
    case "thread":
      return `/${encodeURIComponent(target.environmentId)}/${encodeURIComponent(target.threadId)}`;
    case "pull-requests":
      return "/pull-requests";
    case "issues":
      return "/issues";
    case "workflows":
      return "/workflows";
    case "usage":
      return "/usage";
    case "settings":
      return target.section ? `/settings/${target.section}` : "/settings/general";
  }
}

export function openInClassic(target: ClassicRouteTarget): void {
  if (typeof window === "undefined") return;
  const hashPath = buildClassicHashPath(target);
  const classicUrl = new URL("./classic.html", window.location.href);
  classicUrl.hash = `#${hashPath}`;
  window.location.href = classicUrl.toString();
}
