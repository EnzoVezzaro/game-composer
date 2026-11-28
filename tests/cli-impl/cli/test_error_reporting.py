"""Mock-based tests for IMPL-4: diagnosable `up` stage failures.

No Kiri command, restart, or container action is performed here: every call to
the runtime is replaced with a mock, and the clock is mocked as well.
"""

import io
import subprocess
import sys
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from unittest.mock import patch

from gamecomposer import cli


def _raised(function, *args, **kwargs):
    """Return the RuntimeError raised by `function`, with its real traceback."""
    try:
        function(*args, **kwargs)
    except RuntimeError as exc:
        return exc
    raise AssertionError("expected a RuntimeError")


# Frames named after the runtime's stage functions.  They exist so the
# traceback-based stage detection can be tested without importing or running
# gamecomposer.runtime.
def _build_if_needed(message, args=("build", "--tag", "img")):
    raise RuntimeError(message)


def _wait_for_player(message, args=()):
    raise RuntimeError(message)


def _inspect(message, args=("container", "inspect", "gc-x-nes")):
    raise RuntimeError(message)


def _run(message, args=("run", "--detach")):
    raise RuntimeError(message)


class UpStageTests(unittest.TestCase):
    def test_traceback_names_build_stage(self):
        exc = _raised(_build_if_needed, "Kiri command timed out: build --tag")
        self.assertEqual(cli._up_stage(exc), "build")

    def test_traceback_names_run_stage(self):
        exc = _raised(_run, "Kiri command timed out: run --detach")
        self.assertEqual(cli._up_stage(exc), "run")

    def test_traceback_names_inspect_stage(self):
        exc = _raised(_inspect, "could not read Kiri state for gc-x-nes")
        self.assertEqual(cli._up_stage(exc), "inspect")

    def test_traceback_names_player_ready_stage(self):
        exc = _raised(_wait_for_player, "service 'nes' did not become ready at http://127.0.0.1:8080/")
        self.assertEqual(cli._up_stage(exc), "player-ready")

    def test_real_runtime_build_stack_is_detected(self):
        """Traceback detection also works through the actual runtime function."""
        from gamecomposer import runtime

        def fake_run(_base, *args, **_kwargs):
            if args and args[0] == "build":
                raise RuntimeError("Kiri command timed out: build --tag")
            return subprocess.CompletedProcess(args, 1, stdout="", stderr="")

        with (
            patch.object(runtime, "_run", side_effect=fake_run),
            patch.object(runtime, "_safe_project_path", return_value=Path(".")),
        ):
            exc = _raised(
                runtime._build_if_needed,
                ("kiri",),
                Path("."),
                "project1",
                "nes",
                {"build": "./image"},
            )
        self.assertEqual(cli._up_stage(exc), "build")

    def test_message_fallback_names_each_stage(self):
        cases = (
            ("Kiri command timed out: build --tag", "build"),
            ("Kiri command failed (run --detach): exit 1", "run"),
            ("could not read Kiri state for gc-x-nes", "inspect"),
            ("service 'nes' did not become ready at http://127.0.0.1:8080/", "player-ready"),
            ("something unexpected", "unknown"),
        )
        for message, stage in cases:
            with self.subTest(message=message):
                exc = RuntimeError(message)
                self.assertEqual(cli._up_stage(exc), stage)


class UpFailureReportingTests(unittest.TestCase):
    def _run_main(self, action, execute_mock, *, clock=(0.0, 180.0)):
        argv = ["gamecompose", "--no-open", action] if action == "up" else ["gamecompose", action]
        stderr, stdout = io.StringIO(), io.StringIO()
        with (
            patch.object(sys, "argv", argv),
            patch("gamecomposer.cli.time") as mock_time,
            patch("gamecomposer.cli.execute", execute_mock),
            redirect_stderr(stderr),
            redirect_stdout(stdout),
        ):
            mock_time.monotonic.side_effect = clock
            code = cli.main()
        return code, stderr.getvalue(), stdout.getvalue()

    def test_build_hang_reports_stage_and_elapsed(self):
        failure = RuntimeError("Kiri command timed out: build --tag")
        code, stderr, stdout = self._run_main("up", _raise(failure))
        self.assertNotEqual(code, 0)
        self.assertIn("stage 'build'", stderr)
        self.assertIn("180.0s", stderr)
        self.assertIn("timed out: build", stderr)
        self.assertEqual(stdout, "")

    def test_run_failure_reports_stage(self):
        failure = RuntimeError("Kiri command failed (run --detach): exit 125")
        code, stderr, _ = self._run_main("up", _raise(failure), clock=(0.0, 2.5))
        self.assertEqual(code, 1)
        self.assertIn("stage 'run'", stderr)
        self.assertIn("2.5s", stderr)

    def test_inspect_failure_reports_stage(self):
        failure = RuntimeError("could not read Kiri state for gc-x-nes")
        code, stderr, _ = self._run_main("up", _raise(failure), clock=(0.0, 0.4))
        self.assertEqual(code, 1)
        self.assertIn("stage 'inspect'", stderr)
        self.assertIn("0.4s", stderr)

    def test_player_ready_failure_reports_stage(self):
        failure = RuntimeError("service 'nes' did not become ready at http://127.0.0.1:8080/")
        code, stderr, _ = self._run_main("up", _raise(failure), clock=(0.0, 30.1))
        self.assertEqual(code, 1)
        self.assertIn("stage 'player-ready'", stderr)
        self.assertIn("30.1s", stderr)

    def test_value_error_is_nonzero_and_diagnosable(self):
        failure = ValueError("unknown service: ghost")
        code, stderr, _ = self._run_main("up", _raise(failure), clock=(0.0, 0.1))
        self.assertEqual(code, 2)
        self.assertIn("'up' failed", stderr)
        self.assertIn("0.1s", stderr)

    def test_successful_up_is_silent_on_stderr(self):
        result = "nes: running http://127.0.0.1:54288/"
        execute_mock = lambda *_args: result
        code, stderr, stdout = self._run_main("up", execute_mock, clock=(0.0, 1.0))
        self.assertEqual(code, 0)
        self.assertEqual(stderr, "")
        self.assertIn(result, stdout)

    def test_other_actions_keep_plain_error_reporting(self):
        failure = RuntimeError("boom")
        code, stderr, _ = self._run_main("status", _raise(failure))
        self.assertEqual(code, 1)
        self.assertEqual(stderr, "boom\n")
        self.assertNotIn("stage", stderr)


def _raise(exc):
    """Build a mock `execute` side effect that raises `exc` when called."""

    def execute(*_args, **_kwargs):
        raise exc

    return execute


if __name__ == "__main__":
    unittest.main()
