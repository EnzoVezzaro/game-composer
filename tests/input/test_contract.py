import json

import pytest

from gamecomposer.input import InputConfigError, load_profile, resolve, validate_mapping, validate_profile


@pytest.mark.parametrize("console,count", [("nes", 8), ("snes", 12)])
def test_auto_supplies_every_console_control(console, count):
    assert len(resolve(console, "keyboard")) == count


def test_auto_gamepad_defaults_are_concrete():
    assert resolve("nes", "gamepad")["a"] == "button_0"


def test_manual_uses_exact_mapping():
    mapping = {"up": "I", "down": "K", "left": "J", "right": "L", "a": "F", "b": "D", "start": "Enter", "select": "Shift"}
    assert resolve("nes", "keyboard", "manual", mapping=mapping) == mapping


def test_manual_requires_complete_map():
    with pytest.raises(InputConfigError, match="incomplete"):
        resolve("nes", "keyboard", "manual", mapping={"a": "KeyX"})


def test_hybrid_overlays_explicit_mapping():
    result = resolve("nes", "keyboard", "hybrid", mapping={"a": "KeyC"})
    assert result["a"] == "KeyC"
    assert result["up"] == "ArrowUp"


def test_auto_rejects_explicit_mapping():
    with pytest.raises(InputConfigError, match="auto mode"):
        resolve("nes", "keyboard", "auto", mapping={"a": "x"})


@pytest.mark.parametrize("console,mapping,match", [
    ("nes", {"x": "KeyX"}, "unsupported"),
    ("nes", {"a": ""}, "non-empty"),
    ("nes", {"a": "same", "b": "same"}, "same physical"),
    ("xbox", {}, "unsupported console"),
])
def test_invalid_mapping_rejected(console, mapping, match):
    with pytest.raises(InputConfigError, match=match):
        validate_mapping(console, mapping)


def test_profile_validation_and_precedence(tmp_path):
    profile = {"version": 1, "console": "nes", "device": "keyboard",
               "mapping": {"up": "I", "down": "K", "left": "J", "right": "L", "a": "F", "b": "D", "start": "Enter", "select": "Shift"}}
    checked = validate_profile(profile)
    result = resolve("nes", "keyboard", "hybrid", profile=checked, mapping={"a": "C"})
    assert result["a"] == "C" and result["up"] == "I"
    path = tmp_path / "profile.json"
    path.write_text(json.dumps(profile))
    assert load_profile(path) == checked


@pytest.mark.parametrize("profile,match", [
    ({"version": 2, "console": "nes", "device": "keyboard", "mapping": {}}, "version"),
    ({"version": 1, "console": "nes", "device": "mouse", "mapping": {}}, "device"),
    ({"version": 1, "console": "nes", "device": "keyboard", "mapping": {}, "script": "x"}, "unsupported fields"),
    ({"version": 1, "console": "nes", "device": "keyboard"}, "required"),
])
def test_invalid_profiles_rejected(profile, match):
    with pytest.raises(InputConfigError, match=match):
        validate_profile(profile)


def test_profile_cannot_be_used_for_other_console_or_device():
    profile = {"version": 1, "console": "nes", "device": "keyboard", "mapping": {}}
    with pytest.raises(InputConfigError, match="must match"):
        resolve("snes", "keyboard", profile=profile)


def test_unknown_resolution_mode_rejected():
    with pytest.raises(InputConfigError, match="mode must"):
        resolve("nes", "keyboard", "guess")
