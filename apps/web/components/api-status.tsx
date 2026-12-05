"use client";

import { useHealth } from "@/lib/hooks";

/** Shows whether the API, its database and the live model are reachable. */
export function ApiStatus() {
  const { data, isLoading, isError } = useHealth();
  const [dot, label] = isLoading
    ? ["bg-zinc-400", "Checking API…"]
    : isError || !data
      ? ["bg-critical", "API offline"]
      : data.status === "ok"
        ? ["bg-good", `API online · LLM ${data.llmMode}`]
        : ["bg-critical", "API up · database unreachable"];
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-black/10 px-3 py-1 text-xs text-zinc-700">
      <span aria-hidden className={`h-2 w-2 rounded-full ${dot}`} />
      {label}
    </span>
  );
}
