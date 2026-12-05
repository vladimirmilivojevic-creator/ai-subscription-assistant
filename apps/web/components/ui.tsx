/** Small shared building blocks, kept in one file so the pages stay readable. */

export function Card({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-xl border border-black/10 bg-white p-5 ${className}`}>
      {children}
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-black/10 bg-white p-4">
      <div className="text-xs uppercase tracking-wide text-zinc-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="mt-1 text-xs text-zinc-500">{hint}</div>}
    </div>
  );
}

/** Pass/fail never relies on colour alone: icon + word + colour. */
export function StatusBadge({
  ok,
  okLabel = "passed",
  failLabel = "failed",
}: {
  ok: boolean;
  okLabel?: string;
  failLabel?: string;
}) {
  return ok ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2 py-0.5 text-xs font-medium text-good-text">
      <span aria-hidden>✓</span> {okLabel}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-critical">
      <span aria-hidden>✕</span> {failLabel}
    </span>
  );
}

export function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-xs text-zinc-700">
      {children}
    </span>
  );
}

export function Loading({ what }: { what: string }) {
  return <p className="text-sm text-zinc-500">Loading {what}…</p>;
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-critical"
    >
      {message}
    </p>
  );
}
