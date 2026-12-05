import type { RateLimiter } from "./app";

/**
 * Fixed-window limiter for local dev, Docker and tests. In production the
 * Worker uses Cloudflare's rate limiting binding, which has the same interface.
 */
export function memoryRateLimiter(limit: number, windowMs = 60_000): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>();
  return {
    async limit({ key }) {
      const now = Date.now();
      const current = windows.get(key);
      if (!current || now - current.start >= windowMs) {
        windows.set(key, { start: now, count: 1 });
        return { success: true };
      }
      current.count += 1;
      return { success: current.count <= limit };
    },
  };
}
