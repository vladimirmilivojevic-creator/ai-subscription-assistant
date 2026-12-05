import type { VariantSummary } from "@/lib/types";

/**
 * One measure, one chart: a horizontal bar per variant in a single hue, value
 * labelled at the bar end, exact numbers on hover. Several of these side by
 * side (small multiples) instead of one chart with mixed scales.
 */
export function VariantBars({
  title,
  variants,
  value,
  format,
  max,
  winner,
}: {
  title: string;
  variants: VariantSummary[];
  value: (v: VariantSummary) => number;
  format: (n: number) => string;
  max?: number;
  winner: string | null;
}) {
  const top = max ?? Math.max(...variants.map(value), 0) * 1.1;
  return (
    <figure className="rounded-xl border border-black/10 bg-white p-4">
      <figcaption className="text-sm font-medium">{title}</figcaption>
      <div className="mt-3 space-y-2">
        {variants.map((v) => {
          const n = value(v);
          return (
            <div key={v.variant} className="group relative flex items-center gap-3">
              <span
                className={`w-20 shrink-0 font-mono text-xs ${v.variant === winner ? "font-semibold" : "text-zinc-600"}`}
              >
                {v.variant}
              </span>
              <div className="h-5 flex-1">
                <div
                  className="h-full rounded-r bg-series"
                  style={{ width: `${top > 0 ? Math.max((n / top) * 100, 1) : 0}%` }}
                />
              </div>
              <span className="w-16 shrink-0 text-right text-xs tabular-nums text-zinc-700">
                {format(n)}
              </span>
              <span
                role="tooltip"
                className="pointer-events-none absolute -top-8 left-24 z-10 hidden rounded-md bg-zinc-900 px-2 py-1 text-xs whitespace-nowrap text-white group-hover:block"
              >
                {v.variant}: {format(n)} · {v.model.replace(/^@cf\/[^/]+\//, "")} · prompt{" "}
                {v.promptVersion}
              </span>
            </div>
          );
        })}
      </div>
    </figure>
  );
}
