export const ms = (value: number) =>
  value >= 1000 ? `${(value / 1000).toFixed(1)} s` : `${value} ms`;

export const usd = (value: number) =>
  value === 0 ? "$0" : value < 0.01 ? `$${value.toFixed(5)}` : `$${value.toFixed(2)}`;

export const pct = (value: number) => `${Math.round(value * 100)}%`;

export const shortModel = (model: string | null) =>
  model ? model.replace(/^@cf\/[^/]+\//, "") : "none";

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
