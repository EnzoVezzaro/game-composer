"""Read one ROM out of a ZIP without extracting archive-provided paths."""

from __future__ import annotations

import stat
import struct
import tempfile
import zipfile
import zlib
from contextlib import contextmanager
from pathlib import Path, PurePosixPath

from .library import CHUNK, LibraryError, safe_file_name

MAX_ZIP_BYTES = 128 * 1024 ** 2
MAX_ZIP_ROM_BYTES = 128 * 1024 ** 2
MAX_ZIP_TOTAL_BYTES = 256 * 1024 ** 2
MAX_ZIP_MEMBERS = 128
ZIP_SIGNATURES = (b"PK\x03\x04", b"PK\x05\x06")
ROM_PLATFORMS = {
    ".nes": "nes", ".fds": "nes", ".sfc": "snes", ".smc": "snes", ".gb": "gb",
    ".gbc": "gbc", ".gba": "gba", ".md": "md", ".gen": "md", ".smd": "md",
    ".bin": "md", ".lnx": "lynx", ".a52": "a5200", ".sms": "sms", ".gg": "gg",
    ".n64": "n64", ".z64": "n64", ".v64": "n64", ".nds": "nds", ".pce": "pce",
    ".a26": "a2600", ".ngp": "ngp", ".ngc": "ngp", ".ws": "ws", ".wsc": "ws",
    ".vb": "vb", ".iso": "psx", ".cue": "psx", ".chd": "psx",
}
PASSIVE_SUFFIXES = {".txt", ".md", ".nfo", ".pdf", ".jpg", ".jpeg", ".png", ".gif", ".webp"}

# A CUE needs companion files; a .bin can describe more than one system.
# Neither can be selected unambiguously by the single-cartridge ZIP importer.
ZIP_ROM_PLATFORMS = {suffix: platform for suffix, platform in ROM_PLATFORMS.items()
                     if suffix not in {".bin", ".cue"}}


def is_zip_game(name: str, signature: bytes) -> bool:
    """Catch named archives and simple ZIP downloads with opaque URL names."""
    return Path(name).suffix.lower() == ".zip" or signature.startswith(ZIP_SIGNATURES)


def _check_directory_size(handle, file_size: int) -> None:
    # Bound the central directory before ZipFile allocates a ZipInfo per entry.
    tail_size = min(file_size, 65535 + 22)
    handle.seek(file_size - tail_size)
    tail = handle.read(tail_size)
    end = tail.rfind(b"PK\x05\x06")
    if end < 0 or len(tail) - end < 22:
        raise LibraryError("ZIP archive is corrupt or unreadable.")
    disk, central_disk, local_count, count, size, offset, comment = struct.unpack_from("<4H2IH", tail, end + 4)
    if disk or central_disk or local_count != count or len(tail) - end != 22 + comment:
        raise LibraryError("Split or malformed ZIP archives are not supported.")
    if count > MAX_ZIP_MEMBERS or size > 256 * 1024:
        raise LibraryError("ZIP central directory exceeds the size or entry limit.")
    if offset + size != file_size - tail_size + end:
        raise LibraryError("Invalid ZIP directory (ZIP64 and appended data are not supported).")
    handle.seek(0)


def _rom_member(archive: zipfile.ZipFile) -> zipfile.ZipInfo:
    entries = archive.infolist()
    if len(entries) > MAX_ZIP_MEMBERS:
        raise LibraryError(f"ZIP contains more than {MAX_ZIP_MEMBERS} entries.")
    if sum(info.file_size for info in entries) > MAX_ZIP_TOTAL_BYTES:
        raise LibraryError("ZIP declares too much uncompressed data.")
    candidates = []
    seen = set()
    for info in entries:
        original = info.orig_filename
        name = PurePosixPath(original)
        segments = original.rstrip("/").split("/")
        if (not original or len(original) > 512 or name.is_absolute()
                or any(part in ("", ".", "..") for part in segments)
                or any(ch in original for ch in ("\\", ":", "\x00"))
                or any(ord(ch) < 32 or ord(ch) == 127 for ch in original)):
            raise LibraryError("ZIP contains an unsafe member name.")
        folded = original.rstrip("/").casefold()
        if folded in seen:
            raise LibraryError("ZIP contains duplicate member names.")
        seen.add(folded)
        mode = stat.S_IFMT(info.external_attr >> 16) if info.create_system == 3 else 0
        if mode not in (0, stat.S_IFDIR if info.is_dir() else stat.S_IFREG):
            raise LibraryError("ZIP contains a link or a non-regular file.")
        if info.flag_bits & 1:
            raise LibraryError("Encrypted ZIP members are not supported.")
        if info.compress_type not in (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED):
            raise LibraryError("ZIP uses an unsupported compression method.")
        if info.is_dir() or name.parts[0] == "__MACOSX" or name.name == ".DS_Store":
            continue
        suffix = name.suffix.lower()
        if suffix in ZIP_ROM_PLATFORMS:
            candidates.append(info)
        elif suffix not in PASSIVE_SUFFIXES:
            raise LibraryError("ZIP contains an unsupported member. Use an archive with one ROM and optional documentation.")
    if len(candidates) != 1:
        raise LibraryError("ZIP must contain exactly one supported ROM. Choose a ROM file directly if the archive contains multiple games.")
    return candidates[0]


def _check_rom_header(path: Path, suffix: str, size: int) -> None:
    with path.open("rb") as handle:
        header = handle.read(512)
        if (header.startswith((*ZIP_SIGNATURES, b"MZ", b"\x7fELF", b"%PDF-", b"7z\xbc\xaf\x27\x1c",
                              b"\xfe\xed\xfa\xce", b"\xce\xfa\xed\xfe", b"\xfe\xed\xfa\xcf",
                              b"\xcf\xfa\xed\xfe", b"\xca\xfe\xba\xbe", b"#!"))
                or header.lstrip().lower().startswith((b"<!doctype ", b"<html", b"<script"))):
            raise LibraryError("The ZIP member is not a ROM.")
        valid = size >= 128
        if suffix == ".nes":
            valid = size >= 16 and header.startswith(b"NES\x1a") and (header[4] > 0 or header[9] & 0x0f)
        elif suffix in (".gb", ".gbc"):
            valid = size >= 0x150 and header[0x104:0x108] == b"\xce\xed\x66\x66"
        elif suffix == ".gba":
            valid = size >= 0xc0 and header[4:8] == b"\x24\xff\xae\x51" and header[0xb2] == 0x96
        elif suffix in (".md", ".gen"):
            valid = size >= 0x200 and header[0x100:0x104] == b"SEGA"
        elif suffix == ".nds":
            valid = size >= 0x200 and header[0xc0:0xc8] == b"\x24\xff\xae\x51\x69\x9a\xa2\x21"
        elif suffix == ".lnx":
            valid = size >= 64 and header.startswith(b"LYNX")
        elif suffix == ".chd":
            valid = size >= 64 and header.startswith(b"MComprHD")
        elif suffix in (".n64", ".z64", ".v64"):
            valid = size >= 64 and header[:4] in (b"\x80\x37\x12\x40", b"\x37\x80\x40\x12", b"\x40\x12\x37\x80")
        elif suffix in (".sfc", ".smc"):
            valid = False
            copier_header = 512 if size % 32768 == 512 else 0
            for offset in (0x7fc0, 0xffc0, 0x40ffc0, 0x407fc0):
                handle.seek(offset + copier_header)
                info = handle.read(32)
                if len(info) == 32 and (int.from_bytes(info[28:30], "little")
                                        ^ int.from_bytes(info[30:32], "little")) == 0xffff:
                    valid = True
                    break
        if not valid:
            raise LibraryError("The ZIP member does not look like a ROM for its file type.")


@contextmanager
def game_file(source: Path, platform: str | None = None):
    """Yield a plain ROM or a verified temporary ROM; never yield a ZIP itself."""
    with source.open("rb") as handle:
        signature = handle.read(4)
        if not is_zip_game(source.name, signature):
            yield source
            return
        if signature not in ZIP_SIGNATURES:
            raise LibraryError("The selected file is not a valid ZIP archive.")
        file_size = handle.seek(0, 2)
        if file_size > MAX_ZIP_BYTES:
            raise LibraryError("ZIP exceeds the compressed size limit.")
        _check_directory_size(handle, file_size)
        with tempfile.TemporaryDirectory(prefix="kitty-rom-") as staging:
            try:
                with zipfile.ZipFile(handle) as archive:
                    selected = _rom_member(archive)
                    suffix = PurePosixPath(selected.filename).suffix.lower()
                    if platform and ZIP_ROM_PLATFORMS[suffix] != platform:
                        raise LibraryError(f"The ZIP contains a {ZIP_ROM_PLATFORMS[suffix]} ROM, not a {platform} ROM.")
                    if not 0 < selected.file_size <= MAX_ZIP_ROM_BYTES:
                        raise LibraryError("ZIP ROM is empty or exceeds the uncompressed size limit.")
                    name = safe_file_name(PurePosixPath(selected.filename).stem)[:100] + suffix
                    extracted = Path(staging) / name
                    size = 0
                    with archive.open(selected) as incoming, extracted.open("xb") as output:
                        while chunk := incoming.read(CHUNK):
                            size += len(chunk)
                            if size > MAX_ZIP_ROM_BYTES or size > selected.file_size:
                                raise LibraryError("ZIP ROM exceeds its stated size or the uncompressed size limit.")
                            output.write(chunk)
                    if size != selected.file_size:
                        raise LibraryError("ZIP ROM does not match its stated size.")
                    _check_rom_header(extracted, suffix, size)
            except (OSError, EOFError, RuntimeError, UnicodeError, NotImplementedError, zipfile.BadZipFile,
                    zipfile.LargeZipFile, zlib.error) as exc:
                raise LibraryError("ZIP archive is corrupt or unreadable.") from exc
            yield extracted
