import { parseDocument } from "yaml";

/** A parsed gamecomposer.yml mapping. Schema-specific keys remain forward-compatible. */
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
