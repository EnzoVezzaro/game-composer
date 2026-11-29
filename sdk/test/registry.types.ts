import type { RegistryCatalog, RegistryEntry, RegistryResponse } from "../src/index.js";

declare const response: RegistryResponse<RegistryCatalog>;
if (response.ok) {
  const entry: RegistryEntry | undefined = response.data.entries[0];
  if (entry?.kind === "controller") {
    const mapping: string | undefined = entry.defaultMapping.nes?.a;
    void mapping;
  }
  if (entry?.kind === "game") {
    const sha: string = entry.rom.sha256;
    void sha;
  }
} else {
  const message: string = response.error.message;
  void message;
}

import { entryPlatforms, filterEntries, type ConsoleEntry, type GameRom } from "../src/index.js";
declare const consoles: readonly ConsoleEntry[];
const gba: ConsoleEntry[] = filterEntries(consoles, { platform: "gba" });
const core: string | undefined = gba[0]?.core;
const platforms: string[] = entryPlatforms(gba[0]!);
declare const rom: GameRom;
const romUrl: string | undefined = rom.url;
void core; void platforms; void romUrl;
