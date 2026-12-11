import { describe, expect, it } from "vitest";
import { FREE_TIER_RPD, FREE_TIER_RPM, RateLimiter, rateLimitHeaders } from "@/server/rate-limiter";

describe("RateLimiter", () => {
  it("defaults to 10 requests per minute and 200 per day", () => {
    expect(FREE_TIER_RPM).toBe(10);
    expect(FREE_TIER_RPD).toBe(200);
  });

  it("allows 10 requests within a minute and blocks the 11th until the window slides", () => {
    let clock = 1_000_000;
    const limiter = new RateLimiter({ now: () => clock });

    for (let i = 0; i < 10; i++) {
      const res = limiter.consume();
      expect(res.allowed).toBe(true);
      expect(res.remainingMinute).toBe(9 - i);
      expect(res.remainingDay).toBe(199 - i);
    }

    const blocked = limiter.consume();
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) {
      expect(blocked.reason).toBe("minute");
      expect(blocked.retryAfterSeconds).toBe(60);
      expect(rateLimitHeaders(blocked)["Retry-After"]).toBe("60");
    }

    // Advance 60s so the minute window clears
    clock += 60_000;
    const afterMinute = limiter.consume();
    expect(afterMinute.allowed).toBe(true);
    expect(afterMinute.remainingMinute).toBe(9);
    expect(afterMinute.remainingDay).toBe(189);
  });

  it("allows 200 requests across a day and blocks the 201st until 24h elapse", () => {
    let clock = 10_000_000;
    const limiter = new RateLimiter({ now: () => clock });

    for (let i = 0; i < 200; i++) {
      // Space requests 61 seconds apart after every 10 requests to stay under RPM
      if (i > 0 && i % 10 === 0) {
        clock += 61_000;
      }
      const res = limiter.consume();
      expect(res.allowed).toBe(true);
    }

    // Even after waiting >1 minute, the daily limit of 200 blocks the 201st request
    clock += 61_000;
    const blocked = limiter.consume();
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) {
      expect(blocked.reason).toBe("day");
      expect(blocked.remainingDay).toBe(0);
      expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
    }

    // Advance past 24h from the very first request
    clock = 10_000_000 + 86_400_000;
    const nextDay = limiter.consume();
    expect(nextDay.allowed).toBe(true);
  });
});
