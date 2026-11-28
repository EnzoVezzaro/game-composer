"""Declarative console input contract and deterministic resolver.

NES controls: up/down/left/right, a/b, start/select. SNES adds x/y/l/r.
Profiles are inert YAML/JSON data with ``version: 1`` and ``console``,
``device`` and ``mapping`` keys; executable hooks are never loaded. Resolution
precedence is: auto uses detected device defaults; manual uses the supplied
mapping exactly; hybrid starts from detected defaults and overlays supplied
entries. A supplied profile is the detected/default mapping, then explicit
mapping overrides it.
"""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Mapping

import yaml

CONSOLES = {
    "nes": frozenset({"up", "down", "left", "right", "a", "b", "start", "select"}),
    "snes": frozenset({"up", "down", "left", "right", "a", "b", "x", "y", "l", "r", "start", "select"}),
}
DEVICES = frozenset({"keyboard", "gamepad"})
MODES = frozenset({"auto", "manual", "hybrid"})
DEFAULTS = {
    "keyboard": {"up": "ArrowUp", "down": "ArrowDown", "left": "ArrowLeft", "right": "ArrowRight",
                 "a": "KeyX", "b": "KeyZ", "x": "KeyS", "y": "KeyA", "l": "KeyQ", "r": "KeyW",
                 "start": "Enter", "select": "ShiftRight"},
    "gamepad": {"up": "dpad_up", "down": "dpad_down", "left": "dpad_left", "right": "dpad_right",
                "a": "button_0", "b": "button_1", "x": "button_2", "y": "button_3",
                "l": "button_4", "r": "button_5", "select": "button_8", "start": "button_9"},
}


class InputConfigError(ValueError):
    """An invalid profile or mapping with a path to the problematic value."""


def validate_mapping(console: str, mapping: Mapping[str, Any]) -> dict[str, str]:
    console = console.lower()
    if console not in CONSOLES:
        raise InputConfigError(f"unsupported console {console!r}; expected NES or SNES")
    if not isinstance(mapping, Mapping):
        raise InputConfigError("mapping must be an object of logical control to physical input")
    unknown = sorted(set(mapping) - CONSOLES[console])
    if unknown:
        raise InputConfigError(f"mapping has controls unsupported by {console.upper()}: {', '.join(unknown)}")
    result: dict[str, str] = {}
    for control, physical in mapping.items():
        if not isinstance(physical, str) or not physical.strip():
            raise InputConfigError(f"mapping.{control} must be a non-empty string")
        result[control] = physical.strip()
    values = list(result.values())
    if len(set(values)) != len(values):
        raise InputConfigError("mapping assigns the same physical input to multiple controls")
    return dict(sorted(result.items()))


def validate_profile(profile: Mapping[str, Any]) -> dict[str, Any]:
    if not isinstance(profile, Mapping):
        raise InputConfigError("profile root must be an object")
    allowed = {"version", "console", "device", "mapping"}
    extra = sorted(set(profile) - allowed)
    if extra:
        raise InputConfigError(f"profile contains unsupported fields: {', '.join(extra)}")
    if type(profile.get("version")) is not int or profile.get("version") != 1:
        raise InputConfigError("profile.version must be 1")
    device = profile.get("device")
    if device not in DEVICES:
        raise InputConfigError("profile.device must be 'keyboard' or 'gamepad'")
    console = str(profile.get("console", "")).lower()
    if console not in CONSOLES:
        raise InputConfigError("profile.console must be 'nes' or 'snes'")
    if "mapping" not in profile:
        raise InputConfigError("profile.mapping is required")
    return {"version": 1, "console": console, "device": device,
            "mapping": validate_mapping(console, profile["mapping"])}


def load_profile(path: str | Path) -> dict[str, Any]:
    path = Path(path)
    try:
        text = path.read_text(encoding="utf-8")
        if path.suffix.lower() == ".json":
            data = json.loads(text)
        else:
            data = yaml.safe_load(text)
    except (OSError, json.JSONDecodeError, yaml.YAMLError) as exc:
        raise InputConfigError(f"cannot read profile: {exc}") from exc
    return validate_profile(data)


def resolve(console: str, device: str, mode: str = "auto", *,
            profile: Mapping[str, Any] | None = None,
            mapping: Mapping[str, Any] | None = None) -> dict[str, str]:
    """Resolve a full concrete map using auto, manual, or hybrid semantics."""
    console, device, mode = console.lower(), device.lower(), mode.lower()
    if console not in CONSOLES:
        raise InputConfigError(f"unsupported console {console!r}; expected NES or SNES")
    if device not in DEVICES:
        raise InputConfigError("device must be 'keyboard' or 'gamepad'")
    if mode not in MODES:
        raise InputConfigError("mode must be 'auto', 'manual', or 'hybrid'")
    base: dict[str, str] = {}
    if profile is not None:
        checked = validate_profile(profile)
        if checked["console"] != console or checked["device"] != device:
            raise InputConfigError("profile console and device must match the requested resolver target")
        base.update(checked["mapping"])
    else:
        base.update({key: value for key, value in DEFAULTS[device].items() if key in CONSOLES[console]})
    explicit = validate_mapping(console, mapping or {})
    if mode == "manual":
        merged = explicit
    elif mode == "hybrid":
        merged = {**base, **explicit}
    else:
        if explicit:
            raise InputConfigError("auto mode does not accept an explicit mapping; use hybrid or manual")
        merged = base
    missing = sorted(CONSOLES[console] - set(merged))
    if missing:
        raise InputConfigError(f"resolved {mode} mapping is incomplete; missing: {', '.join(missing)}")
    return validate_mapping(console, merged)
