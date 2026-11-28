import { parseDocument } from "yaml";

/** A local file source relative to the manifest's project directory. */
export interface ProjectPathSource {
  path: string;
}

/** A remote file source whose content is pinned by its SHA-256 digest. */
export interface HttpsSource {
  url: string;
  sha256: string;
  maxBytes?: number;
}

export type GameSource = ProjectPathSource | HttpsSource;

export interface GameComposerService {
  depends_on?: string[];
  console: { platform: string; model?: string };
  environment: {
    os: "linux" | "windows" | "macos" | "steamos";
    distribution?: string;
    image?: string;
    build?: string;
    command: string[];
    args: string[];
    workingDir: string;
    env: Record<string, string>;
  };
  emulator: { source: GameSource; executable: string; args: string[] };
  game: { title: string; platform?: string; source: GameSource };
  controls: { gamepads: number; mapping: Record<string, string> };
  resources: { cpus: number; memory: string };
  storage: { saves: string; writable: string };
  network: { mode: "none" | "bridge" };
  outputs: {
    video: "browser-local" | "none";
    audio: "browser-local" | "none";
    port?: number;
  };
  lifecycle: { restart: "never" | "on-failure"; stopGraceSeconds: number };
}

/** TypeScript shape of the repository's gamecomposer.dev/v0.2 manifest. */
export interface GameComposerManifest {
  apiVersion: "gamecomposer.dev/v0.2";
  name: string;
  runtime: { engine: "kiri" };
  services: Record<string, GameComposerService>;
}

/** Parsed YAML mapping; use GameComposerManifest when the v0.2 contract is expected. */
export type GameComposerConfig = Readonly<Record<string, unknown>>;

export interface ParseConfigOptions {
  /** Used to make parse errors easier to locate; defaults to `gamecomposer.yml`. */
  sourceName?: string;
}

export class ConfigParseError extends Error {
  readonly sourceName: string;

  constructor(message: string, sourceName: string, options?: ErrorOptions) {
    super(`${sourceName}: ${message}`, options);
    this.name = "ConfigParseError";
    this.sourceName = sourceName;
  }
}

/** Machine-readable reason a URL source was rejected. */
export type ConfigSourceValidationCode =
  | "invalid_url"
  | "insecure_url"
  | "invalid_sha256"
  | "invalid_max_bytes";

export class ConfigSourceValidationError extends Error {
  readonly code: ConfigSourceValidationCode;
  readonly sourceName: string;
  readonly sourcePath: string;

  constructor(
    code: ConfigSourceValidationCode,
    message: string,
    sourceName: string,
    sourcePath: string,
    options?: ErrorOptions,
  ) {
    super(`${sourceName}: ${sourcePath}: ${message}`, options);
    this.name = "ConfigSourceValidationError";
    this.code = code;
    this.sourceName = sourceName;
    this.sourcePath = sourcePath;
  }
}

function validateUrlSource(source: unknown, sourceName: string, sourcePath: string): void {
  if (source === null || typeof source !== "object" || Array.isArray(source) || !("url" in source)) return;
  const candidate = source as Record<string, unknown>;
  const fail = (code: ConfigSourceValidationCode, message: string, options?: ErrorOptions): never => {
    throw new ConfigSourceValidationError(code, message, sourceName, sourcePath, options);
  };
  if (typeof candidate.url !== "string") return fail("invalid_url", "url must be a string");
  let parsedUrl: URL | undefined;
  try {
    parsedUrl = new URL(candidate.url);
  } catch (cause) {
    fail("invalid_url", "url is not a valid absolute URL", { cause });
  }
  if (parsedUrl?.protocol !== "https:") fail("insecure_url", "url must use https");
  if (typeof candidate.sha256 !== "string" || !/^[a-fA-F0-9]{64}$/.test(candidate.sha256)) {
    fail("invalid_sha256", "sha256 must contain exactly 64 hexadecimal characters");
  }
  const { maxBytes } = candidate;
  if (maxBytes !== undefined && !(typeof maxBytes === "number" && Number.isSafeInteger(maxBytes) && maxBytes > 0)) {
    fail("invalid_max_bytes", "maxBytes must be a positive integer");
  }
}

function validateUrlSources(config: Record<string, unknown>, sourceName: string): void {
  const services = config.services;
  if (services === null || typeof services !== "object" || Array.isArray(services)) return;
  for (const [serviceName, service] of Object.entries(services)) {
    if (service === null || typeof service !== "object" || Array.isArray(service)) continue;
    for (const kind of ["emulator", "game"] as const) {
      const component = (service as Record<string, unknown>)[kind];
      if (component === null || typeof component !== "object" || Array.isArray(component)) continue;
      validateUrlSource((component as Record<string, unknown>).source, sourceName, `services.${serviceName}.${kind}.source`);
    }
  }
}

/** Parse YAML text and require a mapping at the document root. */
export function parseConfig(
  source: string,
  options: ParseConfigOptions = {},
): GameComposerConfig {
  const sourceName = options.sourceName ?? "gamecomposer.yml";
  let document;
  try {
    document = parseDocument(source, { uniqueKeys: true, prettyErrors: false });
  } catch (cause) {
    throw new ConfigParseError("invalid YAML", sourceName, { cause });
  }

  if (document.errors.length > 0) {
    throw new ConfigParseError(document.errors.map((error) => error.message).join("; "), sourceName);
  }

  const value: unknown = document.toJS();
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new ConfigParseError("expected a YAML mapping at the document root", sourceName);
  }
  validateUrlSources(value as Record<string, unknown>, sourceName);
  return Object.freeze(value as Record<string, unknown>);
}
