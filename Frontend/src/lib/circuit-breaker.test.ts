import { describe, expect, it } from "vitest";

import { CircuitBreaker, CircuitOpenError, isServiceFailure } from "./circuit-breaker";

function makeBreaker() {
  let clock = 0;
  const breaker = new CircuitBreaker("content", {
    failureThreshold: 3,
    openMs: 1000,
    now: () => clock,
  });
  return { breaker, advance: (ms: number) => (clock += ms) };
}

describe("CircuitBreaker", () => {
  it("stays closed below the failure threshold", () => {
    const { breaker } = makeBreaker();
    breaker.onFailure();
    breaker.onFailure();
    expect(breaker.getState()).toBe("CLOSED");
    expect(() => breaker.beforeCall()).not.toThrow();
  });

  it("opens after consecutive failures and rejects calls immediately", () => {
    const { breaker } = makeBreaker();
    for (let i = 0; i < 3; i++) breaker.onFailure();
    expect(breaker.getState()).toBe("OPEN");
    expect(() => breaker.beforeCall()).toThrow(CircuitOpenError);
  });

  it("a success resets the failure count", () => {
    const { breaker } = makeBreaker();
    breaker.onFailure();
    breaker.onFailure();
    breaker.onSuccess();
    breaker.onFailure();
    breaker.onFailure();
    expect(breaker.getState()).toBe("CLOSED");
  });

  it("half-opens after the open period and lets one trial call through", () => {
    const { breaker, advance } = makeBreaker();
    for (let i = 0; i < 3; i++) breaker.onFailure();
    advance(1000);
    expect(breaker.getState()).toBe("HALF_OPEN");
    expect(() => breaker.beforeCall()).not.toThrow();
    expect(() => breaker.beforeCall()).toThrow(CircuitOpenError);
  });

  it("closes when the trial call succeeds", () => {
    const { breaker, advance } = makeBreaker();
    for (let i = 0; i < 3; i++) breaker.onFailure();
    advance(1000);
    breaker.beforeCall();
    breaker.onSuccess();
    expect(breaker.getState()).toBe("CLOSED");
  });

  it("opens again when the trial call fails", () => {
    const { breaker, advance } = makeBreaker();
    for (let i = 0; i < 3; i++) breaker.onFailure();
    advance(1000);
    breaker.beforeCall();
    breaker.onFailure();
    expect(breaker.getState()).toBe("OPEN");
    advance(999);
    expect(breaker.getState()).toBe("OPEN");
  });
});

describe("isServiceFailure", () => {
  it("counts only gateway-type statuses", () => {
    expect([502, 503, 504].every(isServiceFailure)).toBe(true);
    expect([400, 401, 403, 404, 409, 422, 500].some(isServiceFailure)).toBe(false);
  });
});
