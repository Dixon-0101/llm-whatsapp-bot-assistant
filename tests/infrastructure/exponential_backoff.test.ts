import { describe, expect, it } from "vitest";
import { ExponentialBackoff } from "../../src/infrastructure/whatsapp/exponential_backoff.js";

const NO_JITTER = () => 0.5;
const settings = { baseDelayMs: 1000, maxDelayMs: 10_000 };

describe("ExponentialBackoff", () => {
  it("doubles the delay on each attempt", () => {
    const backoff = new ExponentialBackoff(settings, NO_JITTER);
    expect([1, 2, 3, 4].map((attempt) => backoff.delayFor(attempt))).toEqual([1000, 2000, 4000, 8000]);
  });

  it("never exceeds the maximum delay", () => {
    const backoff = new ExponentialBackoff(settings, NO_JITTER);
    expect(backoff.delayFor(20)).toBe(10_000);
  });

  it("varies the delay by at most 20 percent", () => {
    expect(new ExponentialBackoff(settings, () => 0).delayFor(1)).toBe(800);
    expect(new ExponentialBackoff(settings, () => 1).delayFor(1)).toBe(1200);
  });
});
