"""Build Stop on Green, an original mapper-0 NES cartridge.

The background cycles through a palette. Hold A to freeze it on green.
"""
from pathlib import Path

program = bytearray()
labels = {}
branches = []
def emit(hex_bytes):
    program.extend(bytes.fromhex(hex_bytes))
def label(name):
    labels[name] = len(program)
def branch(opcode, dest):
    emit(opcode + " 00")
    branches.append((len(program)-1, dest))

emit("78 D8 A2 FF 9A A9 00 8D 00 20 8D 01 20 85 00 85 01")
label("frame")
emit("2C 02 20")                       # Wait until vertical blank
branch("10", "frame")
emit("A9 01 8D 16 40 A9 00 8D 16 40 AD 16 40 29 01")
branch("D0", "draw")                    # A held: keep current color
emit("E6 00 A5 00 C9 12")
branch("90", "draw")
emit("A9 00 85 00 E6 01")
label("draw")
emit("A5 01 29 03 AA A9 3F 8D 06 20 A9 00 8D 06 20")
palette_offset = len(program) + 1
emit("BD 00 00 8D 07 20 A9 00 8D 06 20 8D 06 20")
emit("4C")
program.extend((0x8000+labels["frame"]).to_bytes(2,"little"))
program[palette_offset:palette_offset+2]=(0x8000+len(program)).to_bytes(2,"little")
emit("16 2A 12 28")
for pos, dest in branches:
    program[pos]=(labels[dest]-pos-1) % 256
rom = program.ljust(16384,b'\xea')
rom[-6:] = bytes.fromhex("00 80 00 80 00 80")
Path(__file__).with_name("green.nes").write_bytes(b"NES\x1a"+bytes([1,1])+bytes(10)+rom+bytes(8192))
