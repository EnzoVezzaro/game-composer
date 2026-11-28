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
  return Object.freeze(value as Record<string, unknown>);
}
