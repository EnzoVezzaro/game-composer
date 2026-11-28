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
export declare class LifecycleError extends Error {
    readonly operation: LifecycleOperation;
    constructor(operation: LifecycleOperation, message: string, options?: {
        cause?: unknown;
    });
}
/** Raised when an adapter does not settle within a request's timeout. */
export declare class LifecycleTimeoutError extends LifecycleError {
    readonly timeoutMs: number;
    constructor(operation: LifecycleOperation, timeoutMs: number);
}
/** Raised when the caller's signal aborts the operation before it settles. */
export declare class LifecycleAbortedError extends LifecycleError {
    constructor(operation: LifecycleOperation, reason?: unknown);
}
/** Raised when the adapter itself fails; the original failure is kept as `cause`. */
export declare class LifecycleTransportError extends LifecycleError {
    constructor(operation: LifecycleOperation, cause: unknown);
}
/**
 * Adapter boundary implemented by the CLI, host application, or another runtime.
 * `request.signal` aborts when the caller cancels or the timeout elapses; adapters
 * should stop work when it fires.
 */
export interface LifecycleTransport {
    invoke<Result = unknown>(request: LifecycleRequest): Promise<Result>;
}
/** Stable SDK facade; result shapes are supplied by the selected runtime adapter. */
export declare class GameComposerClient {
    private readonly transport;
    constructor(transport: LifecycleTransport);
    up<Result = unknown>(options?: LifecycleOptions): Promise<Result>;
    down<Result = unknown>(options?: LifecycleOptions): Promise<Result>;
    status<Result = unknown>(options?: LifecycleOptions): Promise<Result>;
    logs<Result = unknown>(options?: LifecycleOptions): Promise<Result>;
    stop<Result = unknown>(options?: LifecycleOptions): Promise<Result>;
    private invoke;
}
export declare function createGameComposerClient(transport: LifecycleTransport): GameComposerClient;
//# sourceMappingURL=lifecycle.d.ts.map