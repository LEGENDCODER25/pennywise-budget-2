export interface RateLimiterOptions {
  perMinute?: number;
  perDay?: number;
  minuteWindowMs?: number;
  dayWindowMs?: number;
  now?: () => number;
}

export interface RateLimitStatus {
  limitMinute: number;
  remainingMinute: number;
  limitDay: number;
  remainingDay: number;
}

export type RateLimitResult =
  | (RateLimitStatus & {
      allowed: true;
    })
  | (RateLimitStatus & {
      allowed: false;
      reason: "minute" | "day";
      retryAfterSeconds: number;
    });

export const FREE_TIER_RPM = 10;
export const FREE_TIER_RPD = 200;
const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

export class RateLimiter {
  private readonly perMinute: number;
  private readonly perDay: number;
  private readonly minuteWindowMs: number;
  private readonly dayWindowMs: number;
  private readonly now: () => number;
  private timestamps: number[] = [];

  constructor(options: RateLimiterOptions = {}) {
    this.perMinute = options.perMinute ?? FREE_TIER_RPM;
    this.perDay = options.perDay ?? FREE_TIER_RPD;
    this.minuteWindowMs = options.minuteWindowMs ?? MINUTE_MS;
    this.dayWindowMs = options.dayWindowMs ?? DAY_MS;
    this.now = options.now ?? (() => Date.now());
  }

  private prune(currentNow: number): void {
    const dayCutoff = currentNow - this.dayWindowMs;
    if (this.timestamps.length === 0) return;
    let firstValid = 0;
    while (firstValid < this.timestamps.length) {
      const ts = this.timestamps[firstValid];
      if (ts !== undefined && ts > dayCutoff) break;
      firstValid++;
    }
    if (firstValid > 0) {
      this.timestamps = this.timestamps.slice(firstValid);
    }
  }

  status(): RateLimitStatus {
    const currentNow = this.now();
    this.prune(currentNow);
    const minuteCutoff = currentNow - this.minuteWindowMs;
    const minuteCount = this.timestamps.filter((ts) => ts > minuteCutoff).length;
    const dayCount = this.timestamps.length;
    return {
      limitMinute: this.perMinute,
      remainingMinute: Math.max(0, this.perMinute - minuteCount),
      limitDay: this.perDay,
      remainingDay: Math.max(0, this.perDay - dayCount),
    };
  }

  consume(): RateLimitResult {
    const currentNow = this.now();
    this.prune(currentNow);

    const minuteCutoff = currentNow - this.minuteWindowMs;
    const minuteTimestamps = this.timestamps.filter((ts) => ts > minuteCutoff);
    const dayCount = this.timestamps.length;

    if (dayCount >= this.perDay) {
      const oldestDay = this.timestamps[0];
      const retryAfterMs =
        oldestDay !== undefined
          ? Math.max(1_000, oldestDay + this.dayWindowMs - currentNow)
          : this.dayWindowMs;
      return {
        allowed: false,
        reason: "day",
        retryAfterSeconds: Math.ceil(retryAfterMs / 1_000),
        limitMinute: this.perMinute,
        remainingMinute: Math.max(0, this.perMinute - minuteTimestamps.length),
        limitDay: this.perDay,
        remainingDay: 0,
      };
    }

    if (minuteTimestamps.length >= this.perMinute) {
      const oldestMinute = minuteTimestamps[0];
      const retryAfterMs =
        oldestMinute !== undefined
          ? Math.max(1_000, oldestMinute + this.minuteWindowMs - currentNow)
          : this.minuteWindowMs;
      return {
        allowed: false,
        reason: "minute",
        retryAfterSeconds: Math.ceil(retryAfterMs / 1_000),
        limitMinute: this.perMinute,
        remainingMinute: 0,
        limitDay: this.perDay,
        remainingDay: Math.max(0, this.perDay - dayCount),
      };
    }

    this.timestamps.push(currentNow);
    return {
      allowed: true,
      limitMinute: this.perMinute,
      remainingMinute: Math.max(0, this.perMinute - (minuteTimestamps.length + 1)),
      limitDay: this.perDay,
      remainingDay: Math.max(0, this.perDay - (dayCount + 1)),
    };
  }

  reset(): void {
    this.timestamps = [];
  }
}

export function rateLimitHeaders(
  result: RateLimitResult | RateLimitStatus,
): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit-Minute": String(result.limitMinute),
    "X-RateLimit-Remaining-Minute": String(result.remainingMinute),
    "X-RateLimit-Limit-Day": String(result.limitDay),
    "X-RateLimit-Remaining-Day": String(result.remainingDay),
  };
  if ("allowed" in result && !result.allowed) {
    headers["Retry-After"] = String(result.retryAfterSeconds);
  }
  return headers;
}

const GLOBAL_LIMITER_KEY = Symbol.for("ledgerly.geminiRateLimiter");
const globalStore = globalThis as Record<symbol, RateLimiter | undefined>;

export function getGeminiRateLimiter(): RateLimiter {
  if (!globalStore[GLOBAL_LIMITER_KEY]) {
    globalStore[GLOBAL_LIMITER_KEY] = new RateLimiter({
      perMinute: FREE_TIER_RPM,
      perDay: FREE_TIER_RPD,
    });
  }
  return globalStore[GLOBAL_LIMITER_KEY];
}
