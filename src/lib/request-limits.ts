import { ApiError } from "@/lib/api";

const windowMs = 5 * 60 * 1000;
const counts = new Map<string, number>();
let resetsAt = 0;

export function limitRequests(scope: string, limit: number) {
  const now = Date.now();
  if (now >= resetsAt) {
    counts.clear();
    resetsAt = now + windowMs;
  }
  const count = counts.get(scope) ?? 0;
  if (count >= limit) {
    throw new ApiError(429, "Too many requests. Try again later.", {
      "Retry-After": String(Math.ceil((resetsAt - now) / 1000)),
    });
  }
  counts.set(scope, count + 1);
}
