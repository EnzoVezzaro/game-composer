export { ConfigParseError, ConfigSourceValidationError, localPathProblem, manifestSources, parseConfig } from "./config.js";
export type { ConfigSourceValidationCode } from "./config.js";
export type {
  GameComposerConfig,
  GameComposerManifest,
  GameComposerService,
  FileSource,
  GameSource,
  HttpsSource,
  MountSource,
  TemplateSource,
  ParseConfigOptions,
  ProjectPathSource,
} from "./config.js";
export { createGameComposerClient, GameComposerClient } from "./lifecycle.js";
export type {
  InstanceRecord,
  LifecycleOperation,
  LifecycleOptions,
  LifecycleRequest,
  LifecycleTransport,
} from "./lifecycle.js";
export { defaultController, entryPlatforms, filterEntries, REGISTRY_REPO, registryIndexUrl } from "./registry.js";
export type {
  ConsoleEntry,
  ControllerEntry,
  GameEntry,
  GameRom,
  LibraryGame,
  LibrarySourceItem,
  LibrarySourceRequest,
  TemplateSourcePlan,
  ManifestProblem,
  RegistryAsset,
  RegistryCatalog,
  RegistryEntry,
  RegistryFile,
  RegistryFilter,
  RegistryKind,
  RegistryOperation,
  RegistryResponse,
  SandboxProject,
  TemplateEntry,
} from "./registry.js";
