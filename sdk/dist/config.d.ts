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
    console: {
        platform: string;
        model?: string;
    };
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
    };
    resources: {
        cpus: number;
        memory: string;
    };
    storage: {
        saves: string;
        writable: string;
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
export type ConfigSourceValidationCode = "invalid_url" | "insecure_url" | "invalid_sha256" | "invalid_max_bytes";
export declare class ConfigSourceValidationError extends Error {
    readonly code: ConfigSourceValidationCode;
    readonly sourceName: string;
    readonly sourcePath: string;
    constructor(code: ConfigSourceValidationCode, message: string, sourceName: string, sourcePath: string, options?: ErrorOptions);
}
/** Parse YAML text and require a mapping at the document root. */
export declare function parseConfig(source: string, options?: ParseConfigOptions): GameComposerConfig;
//# sourceMappingURL=config.d.ts.map