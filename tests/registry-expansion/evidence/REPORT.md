# Per-entry real-session evidence

Every row is backed by a captured browser frame pair and a real Kiri sandbox. Static checks are never counted as PASS.

| kind | id | status | console | controller | game | evidence |
|---|---|---|---|---|---|---|
| console | ejs-a2600-stella | PASS | ejs-a2600-stella | a2600-pad | Cyloid | `console-ejs-a2600-stella.json` |
| console | ejs-gb-gambatte | PASS | ejs-gb-gambatte | gb-pad | Bit Bang | `console-ejs-gb-gambatte.json` |
| console | ejs-gb-mgba | PASS | ejs-gb-mgba | gb-pad | Max Pirate | `console-ejs-gb-mgba.json` |
| console | ejs-gba-mgba | PASS | ejs-gba-mgba | gba-pad | xniq | `console-ejs-gba-mgba.json` |
| console | ejs-gbc-gambatte | PASS | ejs-gbc-gambatte | gb-pad | GBHack | `console-ejs-gbc-gambatte.json` |
| console | ejs-gbc-mgba | PASS | ejs-gbc-mgba | gb-pad | A Slime Travel | `console-ejs-gbc-mgba.json` |
| console | ejs-n64-mupen | FAIL | ejs-n64-mupen | xbox-pad | Tortimer | `console-ejs-n64-mupen.json` |
| console | ejs-n64-parallel | BLOCKED | ejs-n64-parallel | xbox-pad | Tortimer | `console-ejs-n64-parallel.json` |
| console | ejs-nes-fceumm | PASS | ejs-nes-fceumm | xbox-pad | Stallar | `console-ejs-nes-fceumm.json` |
| console | ejs-nes-nestopia | PASS | ejs-nes-nestopia | xbox-pad | RoboRun NES 1.1 | `console-ejs-nes-nestopia.json` |
| console | ejs-snes-bsnes | BLOCKED | ejs-snes-bsnes | xbox-pad | PoacherMon SNES | `console-ejs-snes-bsnes.json` |
| console | ejs-snes-snes9x | PASS | ejs-snes-snes9x | xbox-pad | PoacherMon SNES | `console-ejs-snes-snes9x.json` |
| controller | a2600-pad | PASS | ejs-a2600-stella | a2600-pad | Cyloid | `controller-a2600-pad.json` |
| controller | a5200-pad | PASS | ejs-gb-gambatte | a5200-pad | Flooder | `controller-a5200-pad.json` |
| controller | a7800-pad | PASS | ejs-gb-gambatte | a7800-pad | Tobu Tobu Girl | `controller-a7800-pad.json` |
| controller | gb-pad | PASS | ejs-gbc-mgba | gb-pad | A Slime Travel | `controller-gb-pad.json` |
| controller | gba-pad | PASS | ejs-gba-mgba | gba-pad | xniq | `controller-gba-pad.json` |
| controller | gbc-pad | PASS | ejs-gbc-gambatte | gbc-pad | Tobu Tobu Girl Deluxe | `controller-gbc-pad.json` |
| controller | gg-pad | PASS | ejs-nes-fceumm | gg-pad | RHDE: Furniture Fight | `controller-gg-pad.json` |
| controller | md-pad | PASS | ejs-nes-fceumm | md-pad | Thwaite | `controller-md-pad.json` |
| controller | ngp-pad | PASS | ejs-gb-gambatte | ngp-pad | Droneboy | `controller-ngp-pad.json` |
| controller | pce-pad | PASS | ejs-gb-gambatte | pce-pad | Porklike GB | `controller-pce-pad.json` |
| controller | phone-virtual | PASS | ejs-nes-fceumm | phone-virtual | Annalog | `controller-phone-virtual.json` |
| controller | playstation-pad | PASS | ejs-nes-fceumm | playstation-pad | Annalog | `controller-playstation-pad.json` |
| controller | sms-pad | PASS | ejs-nes-fceumm | sms-pad | Nova the Squirrel | `controller-sms-pad.json` |
| controller | vb-pad | PASS | ejs-gb-gambatte | vb-pad | PlantBoy | `controller-vb-pad.json` |
| controller | ws-pad | PASS | ejs-gb-gambatte | ws-pad | WYRMHOLE | `controller-ws-pad.json` |
| controller | xbox-pad | PASS | ejs-nes-nestopia | xbox-pad | RoboRun NES 1.1 | `controller-xbox-pad.json` |
| game | atari-pong | PASS | ejs-a2600-stella | a2600-pad | Atari Pong | `game-atari-pong.json` |
| game | cyloid | PASS | ejs-a2600-stella | a2600-pad | Cyloid | `game-cyloid.json` |
| game | db-a-slime-travel | PASS | ejs-gbc-mgba | gb-pad | A Slime Travel | `game-db-a-slime-travel.json` |
| game | db-annalog | PASS | ejs-nes-fceumm | phone-virtual | Annalog | `game-db-annalog.json` |
| game | db-bit-bang | PASS | ejs-gb-gambatte | gb-pad | Bit Bang | `game-db-bit-bang.json` |
| game | db-carazu | PASS | ejs-gb-gambatte | gb-pad | Carazu | `game-db-carazu.json` |
| game | db-croom | PASS | ejs-nes-nestopia | xbox-pad | Concentration Room | `game-db-croom.json` |
| game | db-cybercoaster | PASS | ejs-nes-fceumm | xbox-pad | Cybercoaster | `game-db-cybercoaster.json` |
| game | db-droneboy | PASS | ejs-gb-gambatte | ngp-pad | Droneboy | `game-db-droneboy.json` |
| game | db-flooder | PASS | ejs-gb-gambatte | a5200-pad | Flooder | `game-db-flooder.json` |
| game | db-gbatris | PASS | ejs-gba-mgba | gba-pad | GBAtris | `game-db-gbatris.json` |
| game | db-gbhack | PASS | ejs-gbc-gambatte | gb-pad | GBHack | `game-db-gbhack.json` |
| game | db-grimlight | PASS | ejs-gba-mgba | gba-pad | GRIMLIGHT: The Hollow Bell | `game-db-grimlight.json` |
| game | db-maxpirate | PASS | ejs-gb-mgba | gb-pad | Max Pirate | `game-db-maxpirate.json` |
| game | db-meteorain-gba-jam-2021 | PASS | ejs-gba-mgba | gba-pad | MeteoRain (GBA Jam 2021) | `game-db-meteorain-gba-jam-2021.json` |
| game | db-minicraft-gba | PASS | ejs-gba-mgba | gba-pad | Minicraft for GBA | `game-db-minicraft-gba.json` |
| game | db-novathesquirrel | PASS | ejs-nes-fceumm | sms-pad | Nova the Squirrel | `game-db-novathesquirrel.json` |
| game | db-plantboy | PASS | ejs-gb-gambatte | vb-pad | PlantBoy | `game-db-plantboy.json` |
| game | db-porklike-gb | PASS | ejs-gb-gambatte | pce-pad | Porklike GB | `game-db-porklike-gb.json` |
| game | db-rhde | PASS | ejs-nes-fceumm | gg-pad | RHDE: Furniture Fight | `game-db-rhde.json` |
| game | db-shock-lobster | PASS | ejs-gb-mgba | gb-pad | Shock Lobster | `game-db-shock-lobster.json` |
| game | db-thwaite | PASS | ejs-nes-fceumm | md-pad | Thwaite | `game-db-thwaite.json` |
| game | db-tobutobugirl | PASS | ejs-gb-gambatte | a7800-pad | Tobu Tobu Girl | `game-db-tobutobugirl.json` |
| game | db-tobutobugirldeluxe | PASS | ejs-gbc-gambatte | gbc-pad | Tobu Tobu Girl Deluxe | `game-db-tobutobugirldeluxe.json` |
| game | db-ucity-advance | PASS | ejs-gba-mgba | gba-pad | uCity Advance | `game-db-ucity-advance.json` |
| game | db-wyrmhole | PASS | ejs-gb-gambatte | ws-pad | WYRMHOLE | `game-db-wyrmhole.json` |
| game | db-xniq | PASS | ejs-gba-mgba | gba-pad | xniq | `game-db-xniq.json` |
| game | db-zap-ruder | PASS | ejs-nes-fceumm | xbox-pad | Zap Ruder | `game-db-zap-ruder.json` |
| game | falling-nes | PASS | ejs-nes-nestopia | xbox-pad | Falling NES | `game-falling-nes.json` |
| game | famidash | PASS | ejs-nes-nestopia | xbox-pad | Famidash Demo 5 | `game-famidash.json` |
| game | galaxy-patrol | PASS | ejs-nes-fceumm | xbox-pad | NES Galaxy Patrol | `game-galaxy-patrol.json` |
| game | pipes-2600 | PASS | ejs-a2600-stella | a2600-pad | Pipes 2600 | `game-pipes-2600.json` |
| game | poachermon | PASS | ejs-snes-snes9x | xbox-pad | PoacherMon SNES | `game-poachermon.json` |
| game | roborun-nes | PASS | ejs-nes-nestopia | xbox-pad | RoboRun NES 1.1 | `game-roborun-nes.json` |
| game | stallar | PASS | ejs-nes-fceumm | xbox-pad | Stallar | `game-stallar.json` |
| game | tortimer | PASS | gopher64-n64 | n64-pad | Tortimer | `game-tortimer.json` |
