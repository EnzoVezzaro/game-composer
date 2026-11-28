"""Mock-based tests for _build_if_needed's bounded, configurable build timeout.

No Kiri binary, container, or network is involved: every subprocess boundary is
mocked at the gamecomposer.runtime._run seam.
"""

from __future__ import annotations

import subprocess
from pathlib import Path
from unittest.mock import patch

import pytest

from gamecomposer.runtime import RuntimeError_, _build_if_needed

BASE = ("kiri",)
IMAGE = "gamecomposer-test:local"
RUN = "gamecomposer.runtime._run"


def completed(returncode: int = 0, stdout: str = "", stderr: str = "") -> subprocess.CompletedProcess[str]:
    return subprocess.CompletedProcess(args=[], returncode=returncode, stdout=stdout, stderr=stderr)


@pytest.fixture
def project(tmp_path: Path) -> Path:
    context = tmp_path / "image"
    context.mkdir()
    (context / "Dockerfile").write_text("FROM scratch\n", encoding="utf-8")
    return tmp_path


def environment(project: Path, **overrides) -> dict:
    data = {"os": "linux", "build": "./image", "image": IMAGE}
    data.update(overrides)
    return data


def build_call(run) -> tuple[tuple, dict]:
    return run.call_args.args, run.call_args.kwargs


def test_image_only_service_does_not_invoke_kiri(tmp_path: Path) -> None:
    with patch(RUN) as run:
        result = _build_if_needed(BASE, project, "abc123", "nes", {"image": IMAGE})
    assert result == IMAGE
    run.assert_not_called()


def test_existing_image_skips_build(project: Path) -> None:
    with patch(RUN, return_value=completed(0)) as run:
        result = _build_if_needed(BASE, project, "abc123", "nes", environment(project))
    assert result == IMAGE
    assert run.call_count == 1
    assert run.call_args.args[1:3] == ("image", "inspect")


def test_missing_dockerfile_fails_before_build(project: Path) -> None:
    empty = project / "empty"
    empty.mkdir()
    data = environment(project, build="./empty")
    with patch(RUN, return_value=completed(1)) as run:
        with pytest.raises(RuntimeError_, match="no Dockerfile"):
            _build_if_needed(BASE, project, "abc123", "nes", data)
    assert run.call_count == 1
    assert run.call_args.args[1:3] == ("image", "inspect")


def test_default_timeout_is_240(project: Path) -> None:
    with patch(RUN, side_effect=[completed(1), completed(0)]) as run:
        _build_if_needed(BASE, project, "abc123", "nes", environment(project))
    args, kwargs = build_call(run)
    assert args[1:3] == ("build", "--tag")
    assert kwargs["timeout"] == 240


@pytest.mark.parametrize("value", [30, 600, 3600])
def test_custom_timeout_is_forwarded(project: Path, value: int) -> None:
    with patch(RUN, side_effect=[completed(1), completed(0)]) as run:
        _build_if_needed(BASE, project, "abc123", "nes", environment(project, buildTimeoutSeconds=value))
    args, kwargs = build_call(run)
    assert args[1:3] == ("build", "--tag")
    assert kwargs["timeout"] == value


@pytest.mark.parametrize("value", [29, 3601, 0, -1, "600", True, None, 1.5])
def test_out_of_range_or_wrong_type_is_rejected(project: Path, value) -> None:
    with patch(RUN, side_effect=[completed(1), completed(0)]) as run:
        with pytest.raises(ValueError, match="buildTimeoutSeconds"):
            _build_if_needed(BASE, project, "abc123", "nes", environment(project, buildTimeoutSeconds=value))
    assert run.call_count == 1
    assert run.call_args.args[1:3] == ("image", "inspect")


def _timeout_cause(timeout: int, stdout=None, stderr=None) -> subprocess.TimeoutExpired:
    return subprocess.TimeoutExpired(cmd=["kiri", "build"], timeout=timeout, output=stdout, stderr=stderr)


def test_timeout_surfaces_stdout_and_stderr(project: Path) -> None:
    cause = _timeout_cause(
        240,
        stdout="Step 1/3 : FROM alpine\nStep 2/3 : RUN BROKEN_LAYER_MARKER\n",
        stderr="ERROR: KIRI_STDERR_MARKER at layer 42\n",
    )
    error = RuntimeError_("Kiri command timed out: build --tag")
    error.__cause__ = cause
    with patch(RUN, side_effect=[completed(1), error]):
        with pytest.raises(RuntimeError_) as exc:
            _build_if_needed(BASE, project, "abc123", "nes", environment(project))
    message = str(exc.value)
    assert "240s" in message
    assert "BROKEN_LAYER_MARKER" in message
    assert "KIRI_STDERR_MARKER" in message
    assert exc.value.__cause__ is cause


@pytest.mark.parametrize("value", [30, 3600])
def test_configured_timeout_appears_in_error(project: Path, value: int) -> None:
    cause = _timeout_cause(value, stdout="BUILD_OUTPUT_MARKER")
    error = RuntimeError_("Kiri command timed out: build --tag")
    error.__cause__ = cause
    with patch(RUN, side_effect=[completed(1), error]):
        with pytest.raises(RuntimeError_, match=f"timed out after {value}s") as exc:
            _build_if_needed(BASE, project, "abc123", "nes", environment(project, buildTimeoutSeconds=value))
    assert "BUILD_OUTPUT_MARKER" in str(exc.value)


def test_timeout_raised_directly_by_mock_is_also_surfaced(project: Path) -> None:
    cause = _timeout_cause(240, stdout="DIRECT_TIMEOUT_MARKER")
    with patch(RUN, side_effect=[completed(1), cause]):
        with pytest.raises(RuntimeError_) as exc:
            _build_if_needed(BASE, project, "abc123", "nes", environment(project))
    assert "DIRECT_TIMEOUT_MARKER" in str(exc.value)
    assert exc.value.__cause__ is cause


def test_timeout_with_no_captured_output_is_explicit(project: Path) -> None:
    cause = _timeout_cause(600)
    error = RuntimeError_("Kiri command timed out: build --tag")
    error.__cause__ = cause
    with patch(RUN, side_effect=[completed(1), error]):
        with pytest.raises(RuntimeError_) as exc:
            _build_if_needed(BASE, project, "abc123", "nes", environment(project, buildTimeoutSeconds=600))
    assert "600s" in str(exc.value)
    assert "no build output was captured" in str(exc.value)


def test_timeout_with_bytes_output_is_decoded(project: Path) -> None:
    cause = _timeout_cause(240, stdout=b"BYTE_OUTPUT_MARKER\n")
    error = RuntimeError_("Kiri command timed out: build --tag")
    error.__cause__ = cause
    with patch(RUN, side_effect=[completed(1), error]):
        with pytest.raises(RuntimeError_) as exc:
            _build_if_needed(BASE, project, "abc123", "nes", environment(project))
    assert "BYTE_OUTPUT_MARKER" in str(exc.value)


def test_non_timeout_build_failure_is_not_rewritten(project: Path) -> None:
    failure = RuntimeError_("Kiri command failed (build --tag): exit 1")
    with patch(RUN, side_effect=[completed(1), failure]):
        with pytest.raises(RuntimeError_) as exc:
            _build_if_needed(BASE, project, "abc123", "nes", environment(project))
    assert str(exc.value) == str(failure)
    assert "build output" not in str(exc.value)
