import { T, useGT } from "gt-react";
import {
  AnchorIcon,
  ArrowRightIcon,
  CircleHelpIcon,
  KeyboardIcon,
  MailIcon,
  SproutIcon,
  WorkflowIcon,
  WrenchIcon,
  XIcon,
} from "lucide-react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { FARM_ASSET_URLS, type FarmBuildingId } from "./farmSceneMeta";

interface FarmFieldGuidePopoverProps {
  readonly onClose: () => void;
  readonly onSelectBuilding: (buildingId: FarmBuildingId) => void;
}

export function FarmFieldGuidePopover({ onClose, onSelectBuilding }: FarmFieldGuidePopoverProps) {
  const gt = useGT();

  const plotStates: ReadonlyArray<{
    readonly id: string;
    readonly bedUrl: string;
    readonly cropUrl?: string;
    readonly badge: string;
    readonly badgeVariant: "warning" | "error" | "info" | "success" | "secondary";
    readonly summary: string;
  }> = [
    {
      id: "working",
      bedUrl: FARM_ASSET_URLS.beds.bed_tilled_wet,
      cropUrl: FARM_ASSET_URLS.crops.crop_growing,
      badge: gt`Working`,
      badgeVariant: "info",
      summary: gt`Agent is actively running or setting up a worktree`,
    },
    {
      id: "needs-you",
      bedUrl: FARM_ASSET_URLS.beds.bed_tilled_wet,
      cropUrl: FARM_ASSET_URLS.crops.crop_sprout,
      badge: gt`Needs you`,
      badgeVariant: "warning",
      summary: gt`Approval (!), input (?), guest message, or plan review`,
    },
    {
      id: "ready",
      bedUrl: FARM_ASSET_URLS.beds.bed_tilled_dry,
      cropUrl: FARM_ASSET_URLS.crops.crop_ripe_sunflower,
      badge: gt`Ready · New`,
      badgeVariant: "success",
      summary: gt`Finished work waiting for diff review & Settle`,
    },
    {
      id: "failed",
      bedUrl: FARM_ASSET_URLS.beds.bed_tilled_dry,
      cropUrl: FARM_ASSET_URLS.crops.crop_wilted,
      badge: gt`Failed`,
      badgeVariant: "error",
      summary: gt`Run stopped with an error; inspect or send quick reply`,
    },
    {
      id: "greenhouse",
      bedUrl: FARM_ASSET_URLS.beds.bed_greenhouse,
      badge: gt`Pinned / Plan`,
      badgeVariant: "secondary",
      summary: gt`Glass greenhouse marks pinned focus threads or plans`,
    },
    {
      id: "worktree",
      bedUrl: FARM_ASSET_URLS.beds.bed_worktree,
      cropUrl: FARM_ASSET_URLS.crops.crop_sprout,
      badge: gt`Worktree`,
      badgeVariant: "secondary",
      summary: gt`Timber frame marks an isolated git worktree branch`,
    },
    {
      id: "snoozed",
      bedUrl: FARM_ASSET_URLS.beds.bed_coldframe,
      badge: gt`Snoozed`,
      badgeVariant: "secondary",
      summary: gt`Coldframe holds deferred threads until their wake time`,
    },
    {
      id: "settled",
      bedUrl: FARM_ASSET_URLS.beds.bed_barn_crate,
      badge: gt`Settled`,
      badgeVariant: "secondary",
      summary: gt`Harvested crate for completed threads (archive toggle)`,
    },
  ];

  const landmarks: ReadonlyArray<{
    readonly id: FarmBuildingId;
    readonly icon: React.ReactNode;
    readonly title: string;
    readonly desc: string;
  }> = [
    {
      id: "watermill",
      icon: <WorkflowIcon className="size-3.5 text-info" />,
      title: gt`Workflows`,
      desc: gt`Watermill: running automations & schedules`,
    },
    {
      id: "pier",
      icon: <AnchorIcon className="size-3.5 text-success" />,
      title: gt`Environments`,
      desc: gt`Pier: connected machines, ports & transfers`,
    },
    {
      id: "post-office",
      icon: <MailIcon className="size-3.5 text-warning" />,
      title: gt`Pull Requests`,
      desc: gt`Post Office: PR checks & guest messages`,
    },
    {
      id: "tool-shed",
      icon: <WrenchIcon className="size-3.5 text-muted-foreground" />,
      title: gt`Settings`,
      desc: gt`Tool Shed: providers, usage, MCP & updates`,
    },
  ];

  const shortcuts: ReadonlyArray<{ readonly keys: string; readonly desc: string }> = [
    { keys: "/", desc: gt`Filter & sort` },
    { keys: "N", desc: gt`Next needing you` },
    { keys: "F", desc: gt`Fit manor` },
    { keys: "←↑↓→", desc: gt`Step plots` },
    { keys: "Enter", desc: gt`Open plot` },
    { keys: "?", desc: gt`Field guide` },
  ];

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5">
            <Badge size="sm" variant="secondary">
              <CircleHelpIcon />
              <T>Field guide</T>
            </Badge>
          </div>
          <h2 className="truncate text-sm font-semibold text-foreground">
            <T>Soutii Manor Legend</T>
          </h2>
          <p className="text-2xs text-muted-foreground">
            <T>Every bed is a live thread or project. Click to inspect; double-click to open.</T>
          </p>
        </div>
        <Button size="icon-xs" variant="ghost" aria-label={gt`Close field guide`} onClick={onClose}>
          <XIcon />
        </Button>
      </div>

      <div className="relative min-h-0 flex-1">
        <div className="scrollbar-gutter-both flex max-h-[min(24rem,46dvh)] flex-col gap-2.5 overflow-y-auto pb-5">
          <section className="flex flex-col gap-1.5 rounded-md border border-border/60 bg-background/45 p-2">
            <p className="flex items-center gap-1 text-2xs font-medium text-muted-foreground">
              <SproutIcon className="size-3 text-success" />
              <T>Beds & crop states</T>
            </p>
            <div className="flex flex-col gap-1.5">
              {plotStates.map((item) => (
                <div key={item.id} className="flex items-center gap-2 text-xs">
                  <div className="relative flex size-7 shrink-0 items-center justify-center rounded border border-border/50 bg-muted/50">
                    <img
                      src={item.bedUrl}
                      alt=""
                      aria-hidden
                      className="size-6 object-contain [image-rendering:pixelated]"
                    />
                    {item.cropUrl ? (
                      <img
                        src={item.cropUrl}
                        alt=""
                        aria-hidden
                        className="absolute inset-0 m-auto size-5 -translate-y-0.5 object-contain [image-rendering:pixelated]"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Badge size="sm" variant={item.badgeVariant}>
                        {item.badge}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-2xs leading-tight text-muted-foreground">
                      {item.summary}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-1 rounded-md border border-border/60 bg-background/45 p-2">
            <p className="text-2xs font-medium text-muted-foreground">
              <T>Courtyard landmarks</T>
            </p>
            {landmarks.map((item) => (
              <button
                key={item.id}
                type="button"
                className="flex items-center justify-between gap-2 rounded px-1.5 py-1 text-left transition-colors hover:bg-muted/60"
                onClick={() => onSelectBuilding(item.id)}
              >
                <div className="flex min-w-0 items-center gap-2">
                  {item.icon}
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-foreground">{item.title}</p>
                    <p className="truncate text-2xs text-muted-foreground">{item.desc}</p>
                  </div>
                </div>
                <ArrowRightIcon className="size-3 shrink-0 text-muted-foreground" />
              </button>
            ))}
          </section>

          <section className="flex flex-col gap-1.5 rounded-md border border-border/60 bg-background/45 p-2">
            <p className="flex items-center gap-1 text-2xs font-medium text-muted-foreground">
              <KeyboardIcon className="size-3" />
              <T>Shortcuts & gestures</T>
            </p>
            <div className="grid grid-cols-2 gap-1 text-2xs">
              {shortcuts.map((item) => (
                <div key={item.keys} className="flex items-center gap-1.5">
                  <kbd className="rounded border border-border/80 bg-muted px-1 py-0.5 font-mono text-foreground">
                    {item.keys}
                  </kbd>
                  <span className="truncate text-muted-foreground">{item.desc}</span>
                </div>
              ))}
            </div>
            <p className="text-2xs text-muted-foreground">
              <T>Drag to pan, scroll or pinch to zoom, Cmd/Ctrl-click to multi-select.</T>
            </p>
          </section>
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-6 bg-gradient-to-t from-card via-card/70 to-transparent"
        />
      </div>

      <div className="flex items-center justify-end border-t border-border/50 pt-2">
        <Button size="sm" variant="default" className="w-full" onClick={onClose}>
          <T>Got it</T>
        </Button>
      </div>
    </>
  );
}
