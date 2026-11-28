/** Shared arguments for a lifecycle operation. Paths are interpreted by the adapter. */
export interface LifecycleOptions {
  /** Directory containing the project; defaults are chosen by the adapter. */
  projectDirectory?: string;
  /** Explicit gamecomposer.yml path, when it is not in projectDirectory. */
  configPath?: string;
  /** Optional cancellation signal. */
  signal?: AbortSignal;
}

export type LifecycleOperation = "up" | "down" | "status";

export interface LifecycleRequest extends LifecycleOptions {
  operation: LifecycleOperation;
}

/** Adapter boundary implemented by the CLI, host application, or another runtime. */
export interface LifecycleTransport {
  invoke<Result = unknown>(request: LifecycleRequest): Promise<Result>;
}

/** Stable SDK facade; result shapes are supplied by the selected runtime adapter. */
export class GameComposerClient {
  constructor(private readonly transport: LifecycleTransport) {}

  up<Result = unknown>(options: LifecycleOptions = {}): Promise<Result> {
    return this.transport.invoke<Result>({ ...options, operation: "up" });
  }

  down<Result = unknown>(options: LifecycleOptions = {}): Promise<Result> {
    return this.transport.invoke<Result>({ ...options, operation: "down" });
  }

  status<Result = unknown>(options: LifecycleOptions = {}): Promise<Result> {
    return this.transport.invoke<Result>({ ...options, operation: "status" });
  }
}

export function createGameComposerClient(transport: LifecycleTransport): GameComposerClient {
  return new GameComposerClient(transport);
}
