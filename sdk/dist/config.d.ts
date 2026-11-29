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
export type TemplateSource = {
    id: string;
    version?: string;
} | {
    path: string;
} | HttpsSource;
/** An extra read-only mount. A URL mount is one pinned file. */
export interface MountSource {
    source: FileSource;
    /** Absolute guest path; /gamecomposer/{game,emulator,saves,user,controller} are reserved. */
    target: string;
}
export interface GameComposerService {
    depends_on?: string[];
    console: {
        platform: string;
        model?: string;
    };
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
    emulator: {
        source: GameSource;
        executable: string;
        args: string[];
    };
    game: {
        title: string;
        platform?: string;
        source: GameSource;
    };
    controls: {
        gamepads: number;
        mapping: Record<string, string>;
        profile?: FileSource;
    };
    resources: {
        cpus: number;
        memory: string;
    };
    /** saves and writable are `./` project folders; pinned read-only content goes in mounts. */
    storage: {
        saves: string;
        writable: string;
        mounts?: MountSource[];
    };
    network: {
        mode: "none" | "bridge";
    };
    outputs: {
        video: "browser-local" | "none";
        audio: "browser-local" | "none";
        port?: number;
    };
    lifecycle: {
        restart: "never" | "on-failure";
        stopGraceSeconds: number;
    };
}
/** TypeScript shape of the repository's gamecomposer.dev/v0.2 manifest. */
export interface GameComposerManifest {
    apiVersion: "gamecomposer.dev/v0.2";
    name: string;
    template?: TemplateSource;
    runtime: {
        engine: "kiri";
    };
    services: Record<string, GameComposerService>;
}
/** Parsed YAML mapping; use GameComposerManifest when the v0.2 contract is expected. */
export type GameComposerConfig = Readonly<Record<string, unknown>>;
export interface ParseConfigOptions {
    /** Used to make parse errors easier to locate; defaults to `gamecomposer.yml`. */
    sourceName?: string;
}
export declare class ConfigParseError extends Error {
    readonly sourceName: string;
    constructor(message: string, sourceName: string, options?: ErrorOptions);
}
/** Machine-readable reason a URL source was rejected. */
export type ConfigSourceValidationCode = "invalid_url" | "insecure_url" | "invalid_sha256" | "invalid_max_bytes" | "invalid_path" | "invalid_image";
export declare class ConfigSourceValidationError extends Error {
    readonly code: ConfigSourceValidationCode;
    readonly sourceName: string;
    readonly sourcePath: string;
    constructor(code: ConfigSourceValidationCode, message: string, sourceName: string, sourcePath: string, options?: ErrorOptions);
}
/** Why a local path is unsafe, or null: `./relative` without `..`, or absolute without `.`/`..` segments. */
export declare function localPathProblem(value: unknown): string | null;
/** Every source in a manifest as [manifest path, source]: emulator, game, controller profile, mounts, template. */
export declare function manifestSources(config: Record<string, unknown>): Array<[string, unknown]>;
/** Parse YAML text and require a mapping at the document root. */
export declare function parseConfig(source: string, options?: ParseConfigOptions): GameComposerConfig;
//# sourceMappingURL=config.d.ts.map