import { parseDocument } from "yaml";
export class ConfigParseError extends Error {
    sourceName;
    constructor(message, sourceName, options) {
        super(`${sourceName}: ${message}`, options);
        this.name = "ConfigParseError";
        this.sourceName = sourceName;
    }
}
export class ConfigSourceValidationError extends Error {
    code;
    sourceName;
    sourcePath;
    constructor(code, message, sourceName, sourcePath, options) {
        super(`${sourceName}: ${sourcePath}: ${message}`, options);
        this.name = "ConfigSourceValidationError";
        this.code = code;
        this.sourceName = sourceName;
        this.sourcePath = sourcePath;
    }
}
const SHA256 = /^[a-fA-F0-9]{64}$/;
const IMAGE = /^[^\s@]+(@sha256:[a-fA-F0-9]{64})?$/;
function fail(code, message, sourceName, sourcePath, options) {
    throw new ConfigSourceValidationError(code, message, sourceName, sourcePath, options);
}
/** Why a local path is unsafe, or null: `./relative` without `..`, or absolute without `.`/`..` segments. */
export function localPathProblem(value) {
    if (typeof value !== "string" || !value || value.includes("\0"))
        return "path must be a non-empty string";
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value))
        return "path must not be a URL (file:// and other schemes are rejected)";
    if (!value.startsWith("./") && !value.startsWith("/"))
        return "path must start with './' (project-relative) or '/' (absolute)";
    const parts = (value.startsWith("./") ? value.slice(2) : value.slice(1)).split("/");
    if (parts.some((part) => part === "." || part === ".." || (value.startsWith("./") && part === ""))) {
        return "path must not contain '.' or '..' segments";
    }
    return null;
}
function validateSource(source, sourceName, sourcePath) {
    if (source === null || typeof source !== "object" || Array.isArray(source))
        return;
    const candidate = source;
    if ("path" in candidate) {
        const problem = localPathProblem(candidate.path);
        if (problem)
            fail("invalid_path", problem, sourceName, sourcePath);
        if (candidate.sha256 !== undefined && !(typeof candidate.sha256 === "string" && SHA256.test(candidate.sha256))) {
            fail("invalid_sha256", "sha256 must contain exactly 64 hexadecimal characters", sourceName, sourcePath);
        }
        return;
    }
    if (!("url" in candidate))
        return;
    if (typeof candidate.url !== "string")
        return fail("invalid_url", "url must be a string", sourceName, sourcePath);
    let parsedUrl;
    try {
        parsedUrl = new URL(candidate.url);
    }
    catch (cause) {
        fail("invalid_url", "url is not a valid absolute URL", sourceName, sourcePath, { cause });
    }
    if (parsedUrl?.protocol !== "https:")
        fail("insecure_url", "url must use https", sourceName, sourcePath);
    if (parsedUrl?.username || parsedUrl?.password)
        fail("insecure_url", "url must not embed credentials", sourceName, sourcePath);
    if (typeof candidate.sha256 !== "string" || !SHA256.test(candidate.sha256)) {
        fail("invalid_sha256", "sha256 must contain exactly 64 hexadecimal characters", sourceName, sourcePath);
    }
    const { maxBytes } = candidate;
    if (maxBytes !== undefined && !(typeof maxBytes === "number" && Number.isSafeInteger(maxBytes) && maxBytes > 0)) {
        fail("invalid_max_bytes", "maxBytes must be a positive integer", sourceName, sourcePath);
    }
}
const isMapping = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
/** Every source in a manifest as [manifest path, source]: emulator, game, controller profile, mounts, template. */
export function manifestSources(config) {
    const found = [];
    const services = config.services;
    if (isMapping(services)) {
        for (const [serviceName, service] of Object.entries(services)) {
            if (!isMapping(service))
                continue;
            for (const kind of ["emulator", "game"]) {
                const component = service[kind];
                if (isMapping(component))
                    found.push([`services.${serviceName}.${kind}.source`, component.source]);
            }
            if (isMapping(service.controls) && service.controls.profile !== undefined) {
                found.push([`services.${serviceName}.controls.profile`, service.controls.profile]);
            }
            const mounts = isMapping(service.storage) ? service.storage.mounts : undefined;
            if (Array.isArray(mounts)) {
                mounts.forEach((mount, index) => {
                    if (isMapping(mount))
                        found.push([`services.${serviceName}.storage.mounts[${index}].source`, mount.source]);
                });
            }
        }
    }
    if (isMapping(config.template) && ("url" in config.template || "path" in config.template)) {
        found.push(["template", config.template]);
    }
    return found;
}
function validateUrlSources(config, sourceName) {
    for (const [sourcePath, source] of manifestSources(config))
        validateSource(source, sourceName, sourcePath);
    const services = config.services;
    if (!isMapping(services))
        return;
    for (const [serviceName, service] of Object.entries(services)) {
        if (!isMapping(service) || !isMapping(service.environment))
            continue;
        const { image, build } = service.environment;
        const base = `services.${serviceName}.environment`;
        if (image !== undefined && !(typeof image === "string" && IMAGE.test(image))) {
            fail("invalid_image", "image must be name[:tag] with an optional @sha256:<64 hex> digest", sourceName, `${base}.image`);
        }
        if (build !== undefined) {
            const problem = localPathProblem(build);
            if (problem)
                fail("invalid_path", problem, sourceName, `${base}.build`);
        }
    }
}
/** Parse YAML text and require a mapping at the document root. */
export function parseConfig(source, options = {}) {
    const sourceName = options.sourceName ?? "gamecomposer.yml";
    let document;
    try {
        document = parseDocument(source, { uniqueKeys: true, prettyErrors: false });
    }
    catch (cause) {
        throw new ConfigParseError("invalid YAML", sourceName, { cause });
    }
    if (document.errors.length > 0) {
        throw new ConfigParseError(document.errors.map((error) => error.message).join("; "), sourceName);
    }
    const value = document.toJS();
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
        throw new ConfigParseError("expected a YAML mapping at the document root", sourceName);
    }
    validateUrlSources(value, sourceName);
    return Object.freeze(value);
}
//# sourceMappingURL=config.js.map