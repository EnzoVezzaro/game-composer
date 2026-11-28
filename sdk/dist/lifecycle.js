/** Base class for every error the lifecycle client raises. */
export class LifecycleError extends Error {
    operation;
    constructor(operation, message, options) {
        super(message, options);
        this.name = "LifecycleError";
        this.operation = operation;
    }
}
/** Raised when an adapter does not settle within a request's timeout. */
export class LifecycleTimeoutError extends LifecycleError {
    timeoutMs;
    constructor(operation, timeoutMs) {
        super(operation, `Lifecycle ${operation} timed out after ${timeoutMs}ms`);
        this.name = "LifecycleTimeoutError";
        this.timeoutMs = timeoutMs;
    }
}
/** Raised when the caller's signal aborts the operation before it settles. */
export class LifecycleAbortedError extends LifecycleError {
    constructor(operation, reason) {
        super(operation, `Lifecycle ${operation} was aborted`, { cause: reason });
        this.name = "LifecycleAbortedError";
    }
}
/** Raised when the adapter itself fails; the original failure is kept as `cause`. */
export class LifecycleTransportError extends LifecycleError {
    constructor(operation, cause) {
        const detail = cause instanceof Error ? cause.message : String(cause);
        super(operation, `Lifecycle ${operation} failed: ${detail}`, { cause });
        this.name = "LifecycleTransportError";
    }
}
function validateTimeout(timeoutMs) {
    if (timeoutMs === undefined)
        return;
    if (typeof timeoutMs !== "number" || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
        throw new RangeError("timeoutMs must be a positive finite number");
    }
}
/** Stable SDK facade; result shapes are supplied by the selected runtime adapter. */
export class GameComposerClient {
    transport;
    constructor(transport) {
        this.transport = transport;
    }
    up(options = {}) {
        return this.invoke({ ...options, operation: "up" });
    }
    down(options = {}) {
        return this.invoke({ ...options, operation: "down" });
    }
    status(options = {}) {
        return this.invoke({ ...options, operation: "status" });
    }
    logs(options = {}) {
        return this.invoke({ ...options, operation: "logs" });
    }
    stop(options = {}) {
        return this.invoke({ ...options, operation: "stop" });
    }
    invoke(request) {
        const { operation, timeoutMs, signal: callerSignal } = request;
        try {
            validateTimeout(timeoutMs);
        }
        catch (error) {
            return Promise.reject(error);
        }
        if (callerSignal?.aborted) {
            return Promise.reject(new LifecycleAbortedError(operation, callerSignal.reason));
        }
        const controller = new AbortController();
        const forwarded = { ...request, signal: controller.signal };
        return new Promise((resolve, reject) => {
            let settled = false;
            let timer;
            const settle = (finish) => {
                if (settled)
                    return;
                settled = true;
                if (timer !== undefined)
                    clearTimeout(timer);
                callerSignal?.removeEventListener("abort", onAbort);
                finish();
            };
            const fail = (error) => {
                settle(() => reject(error));
                controller.abort(error);
            };
            function onAbort() {
                fail(new LifecycleAbortedError(operation, callerSignal?.reason));
            }
            callerSignal?.addEventListener("abort", onAbort, { once: true });
            if (timeoutMs !== undefined) {
                timer = setTimeout(() => fail(new LifecycleTimeoutError(operation, timeoutMs)), timeoutMs);
            }
            let pending;
            try {
                pending = Promise.resolve(this.transport.invoke(forwarded));
            }
            catch (error) {
                pending = Promise.reject(error);
            }
            pending.then((result) => settle(() => resolve(result)), (error) => settle(() => reject(error instanceof LifecycleError ? error : new LifecycleTransportError(operation, error))));
        });
    }
}
export function createGameComposerClient(transport) {
    return new GameComposerClient(transport);
}
//# sourceMappingURL=lifecycle.js.map