/** Shared arguments for a lifecycle operation. Paths are interpreted by the adapter. */
export interface LifecycleOptions {
  /** Directory containing the project; defaults are chosen by the adapter. */
  projectDirectory?: string;
  /** Explicit gamecomposer.yml path, when it is not in projectDirectory. */
  configPath?: string;
  /** Optional cancellation signal. */
  signal?: AbortSignal;
  /** Maximum time to wait for the adapter, in milliseconds. */
  timeoutMs?: number;
  /** Manifest service names to act on; empty or omitted means every service. */
  services?: readonly string[];
  /**
   * Instance id (1-16 lowercase letters or digits) of the project copy to act
   * on. Omitted means the default instance "1".
   */
  instance?: string;
  /** With `up`: start another independent instance; the adapter allocates its id. */
  newInstance?: boolean;
}

/**
 * One container of one instance, as listed from Kiri labels (`gamecompose ls --json`).
 * Containers created before instances existed report `instance: "1"` and `manifest: null`.
 */
export interface InstanceRecord {
  container: string;
  id: string;
  /** 12-hex id derived from the resolved manifest path. */
  project: string;
  instance: string;
  service: string;
  manifest: string | null;
  /** Manifest `name`. */
  name: string | null;
  /** Template directory id when the manifest lives in templates/<id>/. */
  template: string | null;
  state: string;
  running: boolean;
  url: string | null;
  hostPort: number | null;
  containerPort: number | null;
  image: string;
  created: string | null;
}

export interface UpRequest extends LifecycleOptions {
  readonly operation: "up";
}

export interface DownRequest extends LifecycleOptions {
  readonly operation: "down";
}

export interface StatusRequest extends LifecycleOptions {
  readonly operation: "status";
}

export interface LogsRequest extends LifecycleOptions {
  readonly operation: "logs";
}

export interface StopRequest extends LifecycleOptions {
  readonly operation: "stop";
}

export type LifecycleOperation = "up" | "down" | "status" | "logs" | "stop";
export type LifecycleRequest = UpRequest | DownRequest | StatusRequest | LogsRequest | StopRequest;

/** Base class for every error the lifecycle client raises. */
export class LifecycleError extends Error {
  readonly operation: LifecycleOperation;

  constructor(operation: LifecycleOperation, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "LifecycleError";
    this.operation = operation;
  }
}

/** Raised when an adapter does not settle within a request's timeout. */
export class LifecycleTimeoutError extends LifecycleError {
  readonly timeoutMs: number;

  constructor(operation: LifecycleOperation, timeoutMs: number) {
    super(operation, `Lifecycle ${operation} timed out after ${timeoutMs}ms`);
    this.name = "LifecycleTimeoutError";
    this.timeoutMs = timeoutMs;
  }
}

/** Raised when the caller's signal aborts the operation before it settles. */
export class LifecycleAbortedError extends LifecycleError {
  constructor(operation: LifecycleOperation, reason?: unknown) {
    super(operation, `Lifecycle ${operation} was aborted`, { cause: reason });
    this.name = "LifecycleAbortedError";
  }
}

/** Raised when the adapter itself fails; the original failure is kept as `cause`. */
export class LifecycleTransportError extends LifecycleError {
  constructor(operation: LifecycleOperation, cause: unknown) {
    const detail = cause instanceof Error ? cause.message : String(cause);
    super(operation, `Lifecycle ${operation} failed: ${detail}`, { cause });
    this.name = "LifecycleTransportError";
  }
}

/**
 * Adapter boundary implemented by the CLI, host application, or another runtime.
 * `request.signal` aborts when the caller cancels or the timeout elapses; adapters
 * should stop work when it fires.
 */
export interface LifecycleTransport {
  invoke<Result = unknown>(request: LifecycleRequest): Promise<Result>;
}

function validateTimeout(timeoutMs: number | undefined): void {
  if (timeoutMs === undefined) return;
  if (typeof timeoutMs !== "number" || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new RangeError("timeoutMs must be a positive finite number");
  }
}

/** Stable SDK facade; result shapes are supplied by the selected runtime adapter. */
export class GameComposerClient {
  constructor(private readonly transport: LifecycleTransport) {}

  up<Result = unknown>(options: LifecycleOptions = {}): Promise<Result> {
    return this.invoke<Result>({ ...options, operation: "up" });
  }

  down<Result = unknown>(options: LifecycleOptions = {}): Promise<Result> {
    return this.invoke<Result>({ ...options, operation: "down" });
  }

  status<Result = unknown>(options: LifecycleOptions = {}): Promise<Result> {
    return this.invoke<Result>({ ...options, operation: "status" });
  }

  logs<Result = unknown>(options: LifecycleOptions = {}): Promise<Result> {
    return this.invoke<Result>({ ...options, operation: "logs" });
  }

  stop<Result = unknown>(options: LifecycleOptions = {}): Promise<Result> {
    return this.invoke<Result>({ ...options, operation: "stop" });
  }

  private invoke<Result>(request: LifecycleRequest): Promise<Result> {
    const { operation, timeoutMs, signal: callerSignal } = request;
    try {
      validateTimeout(timeoutMs);
    } catch (error) {
      return Promise.reject(error);
    }
    if (callerSignal?.aborted) {
      return Promise.reject(new LifecycleAbortedError(operation, callerSignal.reason));
    }

    const controller = new AbortController();
    const forwarded = { ...request, signal: controller.signal } as LifecycleRequest;

    return new Promise<Result>((resolve, reject) => {
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | undefined;

      const settle = (finish: () => void): void => {
        if (settled) return;
        settled = true;
        if (timer !== undefined) clearTimeout(timer);
        callerSignal?.removeEventListener("abort", onAbort);
        finish();
      };
      const fail = (error: LifecycleError): void => {
        settle(() => reject(error));
        controller.abort(error);
      };
      function onAbort(): void {
        fail(new LifecycleAbortedError(operation, callerSignal?.reason));
      }

      callerSignal?.addEventListener("abort", onAbort, { once: true });
      if (timeoutMs !== undefined) {
        timer = setTimeout(() => fail(new LifecycleTimeoutError(operation, timeoutMs)), timeoutMs);
      }

      let pending: Promise<Result>;
      try {
        pending = Promise.resolve(this.transport.invoke<Result>(forwarded));
      } catch (error) {
        pending = Promise.reject(error);
      }
      pending.then(
        (result) => settle(() => resolve(result)),
        (error: unknown) =>
          settle(() => reject(error instanceof LifecycleError ? error : new LifecycleTransportError(operation, error))),
      );
    });
  }
}

export function createGameComposerClient(transport: LifecycleTransport): GameComposerClient {
  return new GameComposerClient(transport);
}
