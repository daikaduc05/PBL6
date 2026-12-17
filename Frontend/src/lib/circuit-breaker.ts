/** Circuit Breaker (Closed → Open → Half-Open) for the BFF's calls to each
 * backend service.
 *
 * - CLOSED: calls go through; consecutive failures are counted.
 * - OPEN: after `failureThreshold` consecutive failures the breaker opens and
 *   calls fail immediately for `openMs`, instead of every request waiting for
 *   the full timeout of a service that is already down.
 * - HALF_OPEN: once `openMs` has passed, one trial call is let through. If it
 *   succeeds the breaker closes; if it fails it opens again.
 *
 * Only failures that say the service itself is unhealthy count: network
 * errors, timeouts and 502/503/504. A 4xx is a normal business answer.
 * State lives in this Node process, one breaker per backend service.
 */
export type BreakerState = "CLOSED" | "OPEN" | "HALF_OPEN";

export interface BreakerOptions {
  failureThreshold: number;
  openMs: number;
  now?: () => number;
}

export class CircuitOpenError extends Error {
  constructor(public readonly service: string) {
    super(`Circuit open for ${service}`);
    this.name = "CircuitOpenError";
  }
}

export class CircuitBreaker {
  private state: BreakerState = "CLOSED";
  private failures = 0;
  private openedAt = 0;
  private trialInFlight = false;
  private readonly now: () => number;

  constructor(
    public readonly service: string,
    private readonly opts: BreakerOptions,
  ) {
    this.now = opts.now ?? Date.now;
  }

  getState(): BreakerState {
    if (this.state === "OPEN" && this.now() - this.openedAt >= this.opts.openMs) {
      this.state = "HALF_OPEN";
    }
    return this.state;
  }

  /** Throws CircuitOpenError when the call must not go out right now. */
  beforeCall(): void {
    const state = this.getState();
    if (state === "OPEN") throw new CircuitOpenError(this.service);
    if (state === "HALF_OPEN") {
      if (this.trialInFlight) throw new CircuitOpenError(this.service);
      this.trialInFlight = true;
    }
  }

  onSuccess(): void {
    this.state = "CLOSED";
    this.failures = 0;
    this.trialInFlight = false;
  }

  onFailure(): void {
    this.trialInFlight = false;
    if (this.state === "HALF_OPEN") {
      this.open();
      return;
    }
    this.failures += 1;
    if (this.failures >= this.opts.failureThreshold) this.open();
  }

  private open(): void {
    this.state = "OPEN";
    this.openedAt = this.now();
    this.failures = 0;
  }
}

const breakers = new Map<string, CircuitBreaker>();

export function breakerFor(service: string): CircuitBreaker {
  let breaker = breakers.get(service);
  if (!breaker) {
    breaker = new CircuitBreaker(service, {
      failureThreshold: Number(process.env.CIRCUIT_FAILURE_THRESHOLD ?? "5"),
      openMs: Number(process.env.CIRCUIT_OPEN_MS ?? "30000"),
    });
    breakers.set(service, breaker);
  }
  return breaker;
}

/** Status codes that mean the service is unhealthy, not that it said no. */
export function isServiceFailure(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}
