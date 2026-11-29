"""Generate the ten distinct, lawful, local ROM files used by the catalog seed.

Each file is a valid iNES 2.0 mapper-0 cartridge: a 16-byte header, 32 KiB of
PRG-ROM (NOP sled with a tight infinite loop and the three 6502 vectors) and
8 KiB of CHR-ROM.  A per-cart ASCII title is embedded in PRG so every file has
its own SHA-256.  These are original, synthetic homebrew test carts: no third
party ROM bytes are copied and no licence needs to be checked.

Run from the worktree root:  python3 tests/catalog_seed/make_assets.py
"""
from __future__ import annotations

import hashlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
ASSETS = HERE / "assets"
COUNT = 10
TITLES = [f"COMPOSER TEST CART {n:02d}".encode("ascii") for n in range(1, COUNT + 1)]


def make_rom(title: bytes) -> bytes:
    header = b"NES\x1a" + bytes([2, 1, 1, 0, 0, 0, 0, 0])
    prg = bytearray(b"\xea" * (32 * 1024))  # NOP sled
    # Reset code at $8000: SEI, LDA #$00, STA $2000, then JMP $8005.
    prg[0:8] = bytes([0x78, 0xA9, 0x00, 0x8D, 0x00, 0x20, 0x4C, 0x05])
    prg[0x20:0x20 + len(title)] = title
    for vector in (0xFFFA, 0xFFFC, 0xFFFE):  # NMI, RESET, IRQ -> $8000
        prg[vector - 0x8000:vector - 0x8000 + 2] = b"\x00\x80"
    chr_rom = b"\x00" * (8 * 1024)
    return header + bytes(prg) + chr_rom


def main() -> None:
    ASSETS.mkdir(parents=True, exist_ok=True)
    digests = []
    for title, name in zip(TITLES, names()):
        data = make_rom(title)
        (ASSETS / name).write_bytes(data)
        digests.append((name, len(data), hashlib.sha256(data).hexdigest()))
    for name, size, digest in digests:
        print(f"{name}\t{size}\t{digest}")
    assert len({d for _, _, d in digests}) == COUNT, "seed ROMs must have distinct digests"


def names() -> list[str]:
    return [f"composer-test-cart-{n:02d}.nes" for n in range(1, COUNT + 1)]


if __name__ == "__main__":
    main()
