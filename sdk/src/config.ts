import { parseDocument } from "yaml";

/**
 * A local file or folder: `./relative` (resolved against the manifest's
 * folder, must stay inside it) or an absolute host path. Hashed, never uploaded.
 */
export interface ProjectPathSource {
  path: string;
  /** Optional pin; checked against the local file on load. */
  sha256?: string;
}

/** A remote file source whose content is pinned by its SHA-256 digest. */
export interface HttpsSource {
  url: string;
  sha256: string;
  maxBytes?: number;
}

/** Any file source: a local path or a pinned HTTPS URL. */
export type FileSource = ProjectPathSource | HttpsSource;
export type GameSource = FileSource;

/** Where a manifest came from: a registry id, a pinned template URL or a local template folder. */
export type TemplateSource =
  | { id: string; version?: string }
  | { path: string }
  | HttpsSource;

/** An extra read-only mount. A URL mount is one pinned file. */
export interface MountSource {
  source: FileSource;
  /** Absolute guest path; /gamecomposer/{game,emulator,saves,user,controller} are reserved. */
  target: string;
}

export interface GameComposerService {
  depends_on?: string[];
  console: { platform: string; model?: string };
  environment: {
    os: "linux" | "windows" | "macos" | "steamos";
    distribution?: string;
    /** Remote runtime: an image reference, optionally `name[:tag]@sha256:<digest>`. */
    image?: string;
    /** Local runtime: a build context folder (`./relative` or absolute). */
    build?: string;
    command: string[];
    args: string[];
    workingDir: string;
    env: Record<string, string>;
  };
  emulator: { source: GameSource; executable: string; args: string[] };
  game: { title: string; platform?: string; source: GameSource };
  controls: { gamepads: number; mapping: Record<string, string>; profile?: FileSource };
  resources: { cpus: number; memory: string };
  /** saves and writable are `./` project folders; pinned read-only content goes in mounts. */
  storage: { saves: string; writable: string; mounts?: MountSource[] };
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
  template?: TemplateSource;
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
  | "invalid_max_bytes"
  | "invalid_path"
  | "invalid_image";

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

const SHA256 = /^[a-fA-F0-9]{64}$/;
const IMAGE = /^[^\s@]+(@sha256:[a-fA-F0-9]{64})?$/;

function fail(code: ConfigSourceValidationCode, message: string, sourceName: string, sourcePath: string, options?: ErrorOptions): never {
  throw new ConfigSourceValidationError(code, message, sourceName, sourcePath, options);
}

/** Why a local path is unsafe, or null: `./relative` without `..`, or absolute without `.`/`..` segments. */
export function localPathProblem(value: unknown): string | null {
  if (typeof value !== "string" || !value || value.includes("\0")) return "path must be a non-empty string";
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value)) return "path must not be a URL (file:// and other schemes are rejected)";
  if (!value.startsWith("./") && !value.startsWith("/")) return "path must start with './' (project-relative) or '/' (absolute)";
  const parts = (value.startsWith("./") ? value.slice(2) : value.slice(1)).split("/");
  if (parts.some((part) => part === "." || part === ".." || (value.startsWith("./") && part === ""))) {
    return "path must not contain '.' or '..' segments";
  }
  return null;
}

function validateSource(source: unknown, sourceName: string, sourcePath: string): void {
  if (source === null || typeof source !== "object" || Array.isArray(source)) return;
  const candidate = source as Record<string, unknown>;
  if ("path" in candidate) {
    const problem = localPathProblem(candidate.path);
    if (problem) fail("invalid_path", problem, sourceName, sourcePath);
    if (candidate.sha256 !== undefined && !(typeof candidate.sha256 === "string" && SHA256.test(candidate.sha256))) {
      fail("invalid_sha256", "sha256 must contain exactly 64 hexadecimal characters", sourceName, sourcePath);
    }
    return;
  }
  if (!("url" in candidate)) return;
  if (typeof candidate.url !== "string") return fail("invalid_url", "url must be a string", sourceName, sourcePath);
  let parsedUrl: URL | undefined;
  try {
    parsedUrl = new URL(candidate.url);
  } catch (cause) {
    fail("invalid_url", "url is not a valid absolute URL", sourceName, sourcePath, { cause });
  }
  if (parsedUrl?.protocol !== "https:") fail("insecure_url", "url must use https", sourceName, sourcePath);
  if (parsedUrl?.username || parsedUrl?.password) fail("insecure_url", "url must not embed credentials", sourceName, sourcePath);
  if (typeof candidate.sha256 !== "string" || !SHA256.test(candidate.sha256)) {
    fail("invalid_sha256", "sha256 must contain exactly 64 hexadecimal characters", sourceName, sourcePath);
  }
  const { maxBytes } = candidate;
  if (maxBytes !== undefined && !(typeof maxBytes === "number" && Number.isSafeInteger(maxBytes) && maxBytes > 0)) {
    fail("invalid_max_bytes", "maxBytes must be a positive integer", sourceName, sourcePath);
  }
}

const isMapping = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Every source in a manifest as [manifest path, source]: emulator, game, controller profile, mounts, template. */
export function manifestSources(config: Record<string, unknown>): Array<[string, unknown]> {
  const found: Array<[string, unknown]> = [];
  const services = config.services;
  if (isMapping(services)) {
    for (const [serviceName, service] of Object.entries(services)) {
      if (!isMapping(service)) continue;
      for (const kind of ["emulator", "game"] as const) {
        const component = service[kind];
        if (isMapping(component)) found.push([`services.${serviceName}.${kind}.source`, component.source]);
      }
      if (isMapping(service.controls) && service.controls.profile !== undefined) {
        found.push([`services.${serviceName}.controls.profile`, service.controls.profile]);
      }
      const mounts = isMapping(service.storage) ? service.storage.mounts : undefined;
      if (Array.isArray(mounts)) {
        mounts.forEach((mount, index) => {
          if (isMapping(mount)) found.push([`services.${serviceName}.storage.mounts[${index}].source`, mount.source]);
        });
      }
    }
  }
  if (isMapping(config.template) && ("url" in config.template || "path" in config.template)) {
    found.push(["template", config.template]);
  }
  return found;
}

function validateUrlSources(config: Record<string, unknown>, sourceName: string): void {
  for (const [sourcePath, source] of manifestSources(config)) validateSource(source, sourceName, sourcePath);
  const services = config.services;
  if (!isMapping(services)) return;
  for (const [serviceName, service] of Object.entries(services)) {
    if (!isMapping(service) || !isMapping(service.environment)) continue;
    const { image, build } = service.environment;
    const base = `services.${serviceName}.environment`;
    if (image !== undefined && !(typeof image === "string" && IMAGE.test(image))) {
      fail("invalid_image", "image must be name[:tag] with an optional @sha256:<64 hex> digest", sourceName, `${base}.image`);
    }
    if (build !== undefined) {
      const problem = localPathProblem(build);
      if (problem) fail("invalid_path", problem, sourceName, `${base}.build`);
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
