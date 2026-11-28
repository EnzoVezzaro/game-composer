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
function validateUrlSource(source, sourceName, sourcePath) {
    if (source === null || typeof source !== "object" || Array.isArray(source) || !("url" in source))
        return;
    const candidate = source;
    const fail = (code, message, options) => {
        throw new ConfigSourceValidationError(code, message, sourceName, sourcePath, options);
    };
    if (typeof candidate.url !== "string")
        return fail("invalid_url", "url must be a string");
    let parsedUrl;
    try {
        parsedUrl = new URL(candidate.url);
    }
    catch (cause) {
        fail("invalid_url", "url is not a valid absolute URL", { cause });
    }
    if (parsedUrl?.protocol !== "https:")
        fail("insecure_url", "url must use https");
    if (typeof candidate.sha256 !== "string" || !/^[a-fA-F0-9]{64}$/.test(candidate.sha256)) {
        fail("invalid_sha256", "sha256 must contain exactly 64 hexadecimal characters");
    }
    const { maxBytes } = candidate;
    if (maxBytes !== undefined && !(typeof maxBytes === "number" && Number.isSafeInteger(maxBytes) && maxBytes > 0)) {
        fail("invalid_max_bytes", "maxBytes must be a positive integer");
    }
}
function validateUrlSources(config, sourceName) {
    const services = config.services;
    if (services === null || typeof services !== "object" || Array.isArray(services))
        return;
    for (const [serviceName, service] of Object.entries(services)) {
        if (service === null || typeof service !== "object" || Array.isArray(service))
            continue;
        for (const kind of ["emulator", "game"]) {
            const component = service[kind];
            if (component === null || typeof component !== "object" || Array.isArray(component))
                continue;
            validateUrlSource(component.source, sourceName, `services.${serviceName}.${kind}.source`);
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