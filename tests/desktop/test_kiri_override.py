"""GAMECOMPOSER_KIRI (desktop Settings > Runtime > Kiri executable) wins over discovery."""
from pathlib import Path

import pytest

from gamecomposer import runtime


def test_override_is_used_when_it_exists(monkeypatch, tmp_path):
    binary = tmp_path / "kiri"
    binary.write_text("#!/bin/sh\n")
    monkeypatch.setenv("GAMECOMPOSER_KIRI", str(binary))
    monkeypatch.setattr(runtime.shutil, "which", lambda name: "/elsewhere/kiri")
    assert runtime._kiri() == (str(binary),)


def test_missing_override_fails_with_the_path(monkeypatch, tmp_path):
    missing = tmp_path / "nope" / "kiri"
    monkeypatch.setenv("GAMECOMPOSER_KIRI", str(missing))
    with pytest.raises(runtime.RuntimeError_, match="Kiri executable from Settings was not found"):
        runtime._kiri()


def test_no_override_keeps_discovery(monkeypatch):
    monkeypatch.delenv("GAMECOMPOSER_KIRI", raising=False)
    monkeypatch.setattr(runtime.shutil, "which", lambda name: "/usr/local/bin/kiri")
    assert runtime._kiri() == ("/usr/local/bin/kiri",)
