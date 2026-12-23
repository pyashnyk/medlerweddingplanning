import Link from "next/link";
import type { ReactNode } from "react";

export function Panel({
  title,
  href,
  setup,
  className = "",
  children,
}: {
  title: string;
  href: string;
  /** Shown in place of the summary when this part isn't set up. */
  setup?: string | null;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className={`min-w-0 ${className}`}>
      <div className="sprig flex min-h-11 items-center justify-between gap-3 border-b border-gold">
        <h2 className="font-display text-2xl font-semibold text-emerald">{title}</h2>
        <Link
          href={href}
          aria-label={`Open ${title}`}
          className="flex min-h-10 items-center text-sm font-semibold text-emerald underline underline-offset-4"
        >
          Open
        </Link>
      </div>
      <div className="pt-4">
        {setup ? (
          <>
            <p className="text-ink-soft">{setup}</p>
            <Link href={href} className="btn btn-quiet mt-3">
              Set up {title.toLowerCase()}
            </Link>
          </>
        ) : (
          children
        )}
      </div>
    </section>
  );
}

/** One total split into parts. Every part is labelled, so color is never the only cue. */
export function SplitBar({ parts }: { parts: { label: string; n: number; show: string; bar: string }[] }) {
  return (
    <>
      <div className="mt-4 flex h-3 gap-0.5 overflow-hidden rounded" aria-hidden>
        {parts.map((p) => p.n > 0 && <div key={p.label} title={`${p.label}: ${p.show}`} className={p.bar} style={{ flexGrow: p.n }} />)}
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
        {parts.map((p) => (
          <div key={p.label} className="flex items-center gap-2">
            <span className={`size-3 rounded-sm ${p.bar}`} aria-hidden />
            <dt>{p.label}</dt>
            <dd className="font-semibold tabular-nums">{p.show}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

export function Figure({ value, label }: { value: string; label: string }) {
  return (
    <p className="font-display text-4xl font-semibold text-emerald">
      {value} <span className="text-2xl font-medium text-ink-soft">{label}</span>
    </p>
  );
}
