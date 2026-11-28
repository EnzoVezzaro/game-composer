"""Contract checks for the public Python lifecycle entry points."""

from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from gamecomposer import api, sdk


class LifecycleContractTests(unittest.TestCase):
    def setUp(self):
        self.directory = TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.manifest = Path(self.directory.name) / "gamecomposer.json"
        self.manifest.write_text("{}", encoding="utf-8")
        self.resolved_manifest = self.manifest.resolve()

    def test_api_dispatches_up_status_and_down_to_runtime(self):
        services = ("frontend", "worker")
        for action in ("up", "status", "down"):
            with self.subTest(action=action):
                with patch("gamecomposer.runtime.invoke", return_value=f"{action} result") as invoke:
                    result = api.execute(self.manifest, action, services)

                self.assertEqual(result, f"{action} result")
                invoke.assert_called_once_with(self.resolved_manifest, action, services)

    def test_sdk_run_project_dispatches_each_lifecycle_action(self):
        services = ("frontend",)
        for action in ("up", "status", "down"):
            with self.subTest(action=action):
                with patch("gamecomposer.sdk.execute", return_value=f"{action} result") as execute:
                    result = sdk.run_project(self.manifest, action, services)

                self.assertEqual(result, f"{action} result")
                execute.assert_called_once_with(self.manifest, action, services)

    def test_sdk_default_action_remains_config(self):
        with patch("gamecomposer.sdk.execute", return_value="configuration") as execute:
            result = sdk.run_project(self.manifest)

        self.assertEqual(result, "configuration")
        execute.assert_called_once_with(self.manifest, "config", ())

    def test_api_rejects_unknown_action_without_runtime_dispatch(self):
        with patch("gamecomposer.runtime.invoke") as invoke:
            with self.assertRaisesRegex(ValueError, "Unknown action: restart"):
                api.execute(self.manifest, "restart")

        invoke.assert_not_called()


if __name__ == "__main__":
    unittest.main()
