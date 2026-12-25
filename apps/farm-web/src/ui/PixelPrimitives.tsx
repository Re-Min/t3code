import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";

export type PixelVariant = "default" | "green" | "amber" | "red" | "blue" | "wood";

export function PixelPanel(props: {
  readonly children: ReactNode;
  readonly className?: string;
  readonly dark?: boolean;
  readonly rivets?: boolean;
}) {
  return (
    <div
      className={`relative ${props.dark ? "px-frame-wood-dark" : "px-frame-wood"} ${props.className ?? ""}`}
    >
      {props.rivets && !props.dark && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1 top-1 h-1 w-1 bg-[#d9b061] shadow-[1px_1px_0_#391f21]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-1 top-1 h-1 w-1 bg-[#d9b061] shadow-[1px_1px_0_#391f21]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1 left-1 h-1 w-1 bg-[#d9b061] shadow-[1px_1px_0_#391f21]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1 right-1 h-1 w-1 bg-[#d9b061] shadow-[1px_1px_0_#391f21]"
          />
        </>
      )}
      {props.children}
    </div>
  );
}

export function PixelButton(
  props: ButtonHTMLAttributes<HTMLButtonElement> & {
    readonly variant?: PixelVariant;
    readonly size?: "sm" | "md";
  },
) {
  const { variant = "default", size = "md", className = "", type = "button", ...rest } = props;
  const variantClass = variant === "default" ? "" : `px-btn-${variant}`;
  const sizeClass =
    size === "sm" ? "text-[11px] px-2 py-1 leading-tight" : "text-[12px] px-3 py-1.5";
  return (
    <button
      type={type}
      className={`px-btn font-pixel ${variantClass} ${sizeClass} ${className}`}
      {...rest}
    />
  );
}

export function PixelBadge(props: {
  readonly children: ReactNode;
  readonly tone?: "neutral" | "green" | "amber" | "red" | "blue";
  readonly className?: string;
}) {
  const toneStyles: Record<NonNullable<typeof props.tone>, string> = {
    neutral: "bg-[#e7d6b3] text-[#3a2414] border-[#5d2c28]",
    green: "bg-[#2e6535] text-[#f3ffe8] border-[#134c4c]",
    amber: "bg-[#b86714] text-[#fff8e1] border-[#4a2612]",
    red: "bg-[#b92d2d] text-[#fff2f2] border-[#4a1418]",
    blue: "bg-[#2667a8] text-[#eef7ff] border-[#15345c]",
  };
  return (
    <span
      className={`font-pixel inline-flex items-center gap-1 border px-1.5 py-0.5 text-[10px] leading-none ${toneStyles[props.tone ?? "neutral"]} ${props.className ?? ""}`}
    >
      {props.children}
    </span>
  );
}

export function PixelKeycap(props: { readonly children: ReactNode; readonly className?: string }) {
  return <kbd className={`px-keycap ${props.className ?? ""}`}>{props.children}</kbd>;
}

export function PixelTooltip(props: {
  readonly label: string;
  readonly shortcut?: string;
  readonly position?: "top" | "bottom";
  readonly children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const posClass =
    props.position === "top"
      ? "bottom-full left-1/2 mb-2 -translate-x-1/2"
      : "top-full left-1/2 mt-2 -translate-x-1/2";

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      {props.children}
      {open && (
        <span
          role="tooltip"
          className={`px-frame-wood-dark pointer-events-none absolute z-50 flex items-center gap-1.5 whitespace-nowrap px-2 py-1 text-[11px] ${posClass}`}
        >
          <span className="font-pixel">{props.label}</span>
          {props.shortcut && <PixelKeycap>{props.shortcut}</PixelKeycap>}
        </span>
      )}
    </span>
  );
}

export function PixelSwitch(props: {
  readonly checked: boolean;
  readonly onChange: (next: boolean) => void;
  readonly label: string;
  readonly disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={props.checked}
      disabled={props.disabled}
      onClick={() => props.onChange(!props.checked)}
      className="inline-flex items-center gap-2 text-left disabled:opacity-45"
    >
      <span
        className={`relative inline-flex h-5 w-9 shrink-0 items-center border-2 border-[#2e222f] transition-colors ${
          props.checked
            ? "bg-[#4e9e42] shadow-[inset_0_2px_0_#2e6535]"
            : "bg-[#8a5c3a] shadow-[inset_0_2px_0_#5d2c28]"
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 border border-[#2e222f] bg-[#fbf0d4] shadow-[inset_1px_1px_0_#ffffff,inset_-1px_-1px_0_#cbb282] transition-transform ${
            props.checked ? "translate-x-4" : "translate-x-0.5"
          }`}
        />
      </span>
      <span className="font-pixel text-[11px] text-[#2c1b12]">{props.label}</span>
    </button>
  );
}

export interface PixelTabItem<T extends string> {
  readonly id: T;
  readonly label: string;
  readonly icon?: ReactNode;
  readonly count?: number;
}

export function PixelTabs<T extends string>(props: {
  readonly tabs: ReadonlyArray<PixelTabItem<T>>;
  readonly activeId: T;
  readonly onChange: (id: T) => void;
}) {
  return (
    <div
      role="tablist"
      className="flex items-end gap-0.5 border-b-2 border-[#391f21] bg-[#d9c293] px-1.5 pt-1.5"
    >
      {props.tabs.map((tab) => {
        const active = tab.id === props.activeId;
        return (
          <button
            key={tab.id}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => props.onChange(tab.id)}
            className={`font-pixel relative flex flex-1 items-center justify-center gap-1 border-x-2 border-t-2 px-2 py-1.5 text-[11px] transition-colors ${
              active
                ? "-mb-[2px] border-[#391f21] bg-[#fbf3df] pb-2 text-[#2c1b12] shadow-[inset_0_2px_0_#ffffff]"
                : "border-[#7d4f32] bg-[#e8d5ac] text-[#5c3e2c] hover:bg-[#f2e4c4]"
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {tab.count !== undefined && tab.count > 0 && (
              <PixelBadge tone="green">{tab.count}</PixelBadge>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function PixelProgressBar(props: {
  readonly value: number; // 0..1
  readonly tone?: "green" | "amber" | "red" | "blue";
  readonly label?: string;
  readonly className?: string;
}) {
  const clamped = Math.max(0, Math.min(1, props.value));
  const fillColor =
    props.tone === "red"
      ? "bg-[#e84855] shadow-[inset_0_2px_0_#ff857a]"
      : props.tone === "amber"
        ? "bg-[#edab32] shadow-[inset_0_2px_0_#ffd94a]"
        : props.tone === "blue"
          ? "bg-[#3888d4] shadow-[inset_0_2px_0_#89ccf8]"
          : "bg-[#4e9e42] shadow-[inset_0_2px_0_#87cc5d]";
  return (
    <div className={`flex items-center gap-2 ${props.className ?? ""}`}>
      <div className="h-3 flex-1 overflow-hidden border-2 border-[#2e222f] bg-[#2a1d17] p-[1px]">
        <div
          className={`h-full transition-[width] duration-200 ${fillColor}`}
          style={{ width: `${Math.round(clamped * 100)}%` }}
        />
      </div>
      {props.label && <span className="font-pixel shrink-0 text-[10px]">{props.label}</span>}
    </div>
  );
}

export interface PixelToastItem {
  readonly id: string;
  readonly message: string;
  readonly tone?: "neutral" | "green" | "amber" | "red";
  readonly actionLabel?: string;
  readonly onAction?: () => void;
}

export function PixelToastStack(props: {
  readonly toasts: ReadonlyArray<PixelToastItem>;
  readonly onDismiss: (id: string) => void;
}) {
  if (props.toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed right-3 top-14 z-50 flex flex-col items-end gap-1.5">
      {props.toasts.map((toast) => (
        <div
          key={toast.id}
          className="px-frame-wood-dark pointer-events-auto flex items-center gap-3 px-3.5 py-2 text-xs"
        >
          <span
            className={`h-2 w-2 shrink-0 ${
              toast.tone === "red"
                ? "bg-[#ef4444]"
                : toast.tone === "amber"
                  ? "bg-[#ffd84d]"
                  : toast.tone === "green"
                    ? "bg-[#4ade80]"
                    : "bg-[#e2b47c]"
            }`}
          />
          <span className="font-pixel text-[12px]">{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <PixelButton
              variant="amber"
              size="sm"
              onClick={() => {
                toast.onAction?.();
                props.onDismiss(toast.id);
              }}
            >
              {toast.actionLabel}
            </PixelButton>
          )}
        </div>
      ))}
    </div>
  );
}

export function PixelModal(props: {
  readonly title: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
  readonly widthClass?: string;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) props.onClose();
      }}
    >
      <PixelPanel
        rivets
        className={`flex max-h-[88vh] w-full flex-col overflow-hidden ${props.widthClass ?? "max-w-xl"}`}
      >
        <div className="px-wood-bar flex items-center justify-between px-3.5 py-2">
          <span className="font-pixel text-[12px] tracking-wide">{props.title}</span>
          <PixelButton variant="red" size="sm" onClick={props.onClose} aria-label="关闭窗口">
            ✕
          </PixelButton>
        </div>
        <div className="px-scroll overflow-y-auto p-4">{props.children}</div>
      </PixelPanel>
    </div>
  );
}
