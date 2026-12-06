// Types for the registry, library and sandbox operations served by the
// Python API (`gamecomposer.api.request`).  Every call returns an envelope.

export type RegistryKind = "template" | "console" | "game" | "controller";

export interface RegistryFile {
  readonly path: string;
  readonly size: number;
  readonly sha256: string;
}

interface RegistryEntryBase {
  readonly kind: RegistryKind;
  readonly id: string;
  readonly name: string;
  readonly version?: string;
  readonly publisher?: string;
  readonly description?: string;
  readonly license?: string;
  readonly tags?: readonly string[];
  readonly size?: number;
  readonly verified?: boolean;
  readonly files: readonly RegistryFile[];
}

export interface RegistryAsset {
  readonly kind: "game" | "emulator";
  readonly title?: string;
  readonly target?: string;
  readonly bundled: boolean;
  readonly path?: string;
  readonly url?: string;
  readonly sha256: string;
  readonly size?: number;
  readonly license?: string;
  readonly sourceUrl?: string;
}

export interface TemplateEntry extends RegistryEntryBase {
  readonly kind: "template";
  readonly consoles: readonly string[];
  readonly manifest: RegistryFile;
  readonly assets: readonly RegistryAsset[];
  readonly uses?: { readonly consoles: readonly string[]; readonly games: readonly string[]; readonly controllers: readonly string[] };
  readonly icon?: RegistryFile;
}

type EmulatorSource = { readonly sha256: string; readonly size?: number }
  & ({ readonly url: string; readonly maxBytes?: number; readonly path?: never }
    | { readonly path: string; readonly url?: never });

export interface ConsoleEntry extends RegistryEntryBase {
  readonly kind: "console";
  readonly platform: string;
  readonly model?: string;
  /** Optional metadata; the runtime reads manifest.emulator.source instead. */
  readonly emulator?: { readonly name: string; readonly version: string; readonly source?: EmulatorSource; readonly license?: string; readonly sourceUrl?: string };
  /** EmulatorJS core the player page loads (`EJS_core`), e.g. "gba" or "stella2014". */
  readonly core?: string;
  readonly licenseNote?: string;
  readonly licenseFile?: string;
  readonly supportedControls: readonly string[];
  readonly buildContext: string;
  /** Service fragment merged into a composed manifest. */
  readonly manifest: Readonly<Record<string, unknown>> & {
    readonly emulator: Readonly<Record<string, unknown>> & { readonly source: EmulatorSource };
  };
  readonly icon?: RegistryFile;
}

export interface GameEntry extends RegistryEntryBase {
  readonly kind: "game";
  readonly platform: string;
  readonly consoles: readonly string[];
  readonly sourceUrl?: string;
  readonly cover?: RegistryFile;
  readonly licenseFile?: string;
  readonly licenseNote?: string;
  /** Bundled ROMs have `path`; others are fetched from the pinned https `url`. */
  readonly rom: GameRom;
}

export type GameRom = {
  readonly fileName: string;
  readonly sha256: string;
  readonly size: number;
} & ({ readonly bundled: true; readonly path: string; readonly url?: string }
  | { readonly bundled?: false; readonly url: string; readonly path?: string });

export interface ControllerEntry extends RegistryEntryBase {
  readonly kind: "controller";
  readonly gamepads: number;
  readonly buttons: readonly string[];
  readonly defaultMapping: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly keyboardFallback?: Readonly<Record<string, string>>;
  readonly targets?: readonly string[];
  readonly layout?: RegistryFile;
  /** On-screen pad (phone over QR) rather than a physical gamepad. */
  readonly virtual?: boolean;
}

export type RegistryEntry = TemplateEntry | ConsoleEntry | GameEntry | ControllerEntry;

export interface RegistryCatalog {
  readonly state: "online" | "offline";
  /** "Offline, showing cached catalog" when state is offline. */
  readonly message: string;
  readonly url: string;
  readonly version?: string;
  readonly fetchedAt?: number;
  readonly entries: readonly RegistryEntry[];
}

export interface ManifestProblem {
  readonly path: string;
  readonly message: string;
}

export interface LibraryGame {
  readonly id: string;
  readonly source: "registry" | "local" | "url" | "upload";
  readonly url?: string;
  readonly name: string;
  readonly platform: string;
  readonly consoleId: string | null;
  readonly fileName: string;
  readonly sha256: string;
  readonly size?: number;
  readonly favorite: boolean;
  readonly notes?: string;
  readonly lastPlayedAt?: number | null;
  readonly coverPath?: string | null;
  readonly storedPath?: string;
  readonly originalPath?: string;
}

/** `library.addSource`: exactly one of `url` (with its required `sha256` pin) or an absolute `path`. */
export type LibrarySourceRequest =
  & { readonly kind: "console" | "game" | "controller"; readonly name?: string; readonly maxBytes?: number }
  & ({ readonly url: string; readonly sha256: string; readonly path?: never } | { readonly path: string; readonly url?: never; readonly sha256?: never })
  & { /** console: the registry console that supplies runtime and player. */ readonly baseId?: string; /** game: the console it runs on. */ readonly consoleId?: string };

/** A console or controller added from a URL or a path. */
export interface LibrarySourceItem {
  readonly id: string;
  readonly source: "url" | "local";
  readonly provenance: "url" | "file" | "folder";
  readonly name: string;
  readonly sha256: string;
  readonly size?: number;
  readonly url?: string;
  readonly originalPath?: string;
  readonly storedPath?: string;
  readonly fileName?: string;
  /** Consoles: replaces the base console's emulator core, or its build context. */
  readonly role?: "emulator" | "build";
  readonly baseId?: string;
  readonly platform?: string;
  readonly buildPath?: string;
  /** Controllers: the profile's buttons and mapping. */
  readonly gamepads?: number;
  readonly buttons?: readonly string[];
  readonly targets?: readonly string[];
  readonly defaultMapping?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  readonly platforms?: readonly string[];
}

/** `sandbox.planTemplateSource`: a template from a pinned URL or a local folder. */
export interface TemplateSourcePlan {
  readonly ok: boolean;
  readonly manifestText: string;
  readonly errors: readonly ManifestProblem[];
  readonly missingFiles: readonly { readonly field: string; readonly path: string }[];
  readonly template: { readonly url: string; readonly sha256: string; readonly maxBytes?: number } | { readonly path: string };
}

export interface SandboxProject {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly path: string;
  readonly manifestPath: string;
  readonly createdAt: number;
  readonly lastAction?: string;
  readonly source:
    | { readonly kind: "template"; readonly templateId: string; readonly templateVersion?: string | null }
    | { readonly kind: "parts"; readonly consoleId: string; readonly gameId: string; readonly controllerId: string }
    | { readonly kind: "template-source"; readonly url?: string; readonly sha256?: string; readonly path?: string };
}

export type RegistryOperation =
  | "registry.catalog" | "registry.list" | "registry.preview"
  | "library.list" | "library.add" | "library.addLocalGame" | "library.addLocalFolder" | "library.updateGame"
  | "library.remove" | "library.favorite"
  | "manifest.validate" | "sandbox.checkName" | "sandbox.planTemplate" | "sandbox.compose"
  | "sandbox.create" | "sandbox.list" | "sandbox.get" | "sandbox.readManifest" | "sandbox.saveManifest"
  | "library.addSource" | "sandbox.planTemplateSource" | "sandbox.createFromTemplateSource";

export type RegistryResponse<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: { readonly type: string; readonly message: string } };

/** Repository that hosts the public registry index. */
export const REGISTRY_REPO = "EnzoVezzaro/game-composer-registry";

/** Raw index URL for one registry commit; clients should pin a commit, not a branch. */
export function registryIndexUrl(commit: string, repo: string = REGISTRY_REPO): string {
  if (!/^[0-9a-f]{7,40}$/.test(commit)) throw new TypeError(`registry commit must be a hex SHA: ${commit}`);
  return `https://raw.githubusercontent.com/${repo}/${commit}/index.json`;
}

/**
 * Platforms an entry covers, sorted: `platform` for consoles and games,
 * `consoles` for templates (they list platforms), and every key of a
 * controller's `defaultMapping`.
 */
export function entryPlatforms(entry: RegistryEntry): string[] {
  const found = new Set<string>();
  if ("platform" in entry && typeof entry.platform === "string" && entry.platform) found.add(entry.platform);
  if (entry.kind === "template") for (const id of entry.consoles ?? []) found.add(id);
  if (entry.kind === "controller") for (const id of Object.keys(entry.defaultMapping ?? {})) found.add(id);
  return [...found].sort();
}

export interface RegistryFilter {
  readonly kind?: RegistryKind;
  /** Platform id ("gba") or, for games, a console id they list. Case-insensitive. */
  readonly platform?: string;
  /** Case-insensitive text matched against id, name, description, publisher, model, core, platforms and tags. */
  readonly query?: string;
}

/** Same matching rules as the Python `Registry.entries` and `kitty registry ls`. */
export function filterEntries<T extends RegistryEntry>(entries: readonly T[], filter: RegistryFilter = {}): T[] {
  const platform = filter.platform?.toLowerCase();
  const needle = filter.query?.trim().toLowerCase() ?? "";
  return entries.filter((entry) => {
    if (filter.kind && entry.kind !== filter.kind) return false;
    const platforms = entryPlatforms(entry);
    if (platform) {
      const consoles = entry.kind === "game" ? entry.consoles ?? [] : [];
      if (!platforms.includes(platform) && !consoles.includes(platform)) return false;
    }
    if (!needle) return true;
    const extra = entry.kind === "console" ? [entry.model ?? "", entry.core ?? ""] : [];
    const haystack = [entry.id, entry.name, entry.description ?? "", entry.publisher ?? "", ...extra,
      ...platforms, ...(entry.tags ?? [])].join(" ").toLowerCase();
    return haystack.includes(needle);
  });
}

/** Default controller for a platform: dedicated pads first, generic pads next, virtual pads last. */
export function defaultController(entries: readonly RegistryEntry[], platform: string): ControllerEntry | undefined {
  const pads = entries.filter((e): e is ControllerEntry => e.kind === "controller" && entryPlatforms(e).includes(platform));
  const rank = (pad: ControllerEntry) => (pad.virtual || /phone|virtual/i.test(pad.id) ? 1000 : 0) + entryPlatforms(pad).length;
  return pads.map((pad, index) => ({ pad, index })).sort((a, b) => rank(a.pad) - rank(b.pad) || a.index - b.index)[0]?.pad;
}
