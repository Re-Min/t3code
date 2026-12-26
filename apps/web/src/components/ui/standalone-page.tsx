import type { ReactNode } from "react";

export function StandalonePage({ children }: { readonly children: ReactNode }) {
  return (
    // The page owns scrolling because root cannot scroll; safe centering keeps oversized cards top-aligned.
    <div className="flex h-full items-center-safe justify-center overflow-y-auto scrollbar-gutter-both bg-background px-4 py-10 text-foreground sm:px-6">
      <section className="dialog-glass w-full max-w-xl rounded-2xl border p-6">{children}</section>
    </div>
  );
}

export function StandalonePageHeader({
  context,
  title,
  description,
}: {
  readonly context?: ReactNode;
  readonly title: ReactNode;
  readonly description: ReactNode;
}) {
  return (
    <>
      <div className="flex items-center justify-between gap-3 text-muted-foreground">
        {/* oxlint-disable-next-line t3code/no-untranslated-copy -- product wordmark */}
        <span className="flex items-center gap-2 text-foreground" role="img" aria-label="Soutii">
          <svg aria-hidden viewBox="0 0 20 20" className="size-5 shrink-0" fill="none">
            <rect width="20" height="20" rx="5" className="fill-primary" />
            <path
              d="M10 15V9M10 10C10 7.2 7.8 5.5 5 5.5C5 8.3 6.8 10.2 10 10ZM10 9.5C10 6.8 12.2 5 15 5C15 7.8 13.2 9.7 10 9.5Z"
              className="stroke-primary-foreground"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          {/* oxlint-disable-next-line t3code/no-untranslated-copy -- product wordmark */}
          <span className="text-lg font-semibold tracking-tight">Soutii</span>
        </span>
        {context ? <span className="text-sm">{context}</span> : null}
      </div>
      <h1 className="mt-6 text-xl leading-tight font-semibold">{title}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{description}</p>
    </>
  );
}
