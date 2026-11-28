"""Docker-style instances: naming, ports, storage, listing and isolation."""

from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

import pytest
import yaml

sys.path.insert(0, str(Path(__file__).parent))
from fake_kiri import FakeKiri  # noqa: E402

from gamecomposer import api, cli, instances, runtime  # noqa: E402

FIXTURE = Path(__file__).parents[1] / "configs" / "local-sources"


@pytest.fixture
def kiri(monkeypatch):
    fake = FakeKiri()
    monkeypatch.setattr(runtime, "_run", fake)
    monkeypatch.setattr(runtime, "_kiri", lambda: ("kiri",))
    monkeypatch.setattr(runtime, "_wait_for_player", lambda *_a, **_k: None)
    monkeypatch.setattr(runtime, "_build_if_needed", lambda *_a, **_k: "image:test")
    return fake


def make_project(root: Path, name: str = "duo") -> Path:
    """A two-service manifest (snes depends on nes) built from the local fixture."""
    project = root / name
    shutil.copytree(FIXTURE / "assets", project / "assets")
    document = yaml.safe_load((FIXTURE / "gamecomposer.yml").read_text())
    document["name"] = name
    nes = document["services"]["nes"]
    snes = json.loads(json.dumps(nes))
    snes["depends_on"] = ["nes"]
    snes["outputs"]["port"] = 8088
    snes["storage"] = {"saves": "./data/snes/saves", "writable": "./data/snes/user"}
    document["services"]["snes"] = snes
    manifest = project / "gamecomposer.yml"
    manifest.write_text(yaml.safe_dump(document))
    return manifest


# --- naming ---------------------------------------------------------------

def test_default_instance_keeps_legacy_container_name():
    assert instances.container_name("abc123abc123", "1", "nes") == "gc-abc123abc123-nes"
    assert instances.container_name("abc123abc123", None, "nes") == "gc-abc123abc123-nes"


def test_other_instances_get_unique_names_that_cannot_collide():
    a = instances.container_name("abc123abc123", "2", "nes")
    assert a == "gc-abc123abc123_2-nes"
    # service "2-nes" on the default instance must not collide with nes on instance 2
    assert instances.container_name("abc123abc123", "1", "2-nes") != a
    assert instances.container_name("abc123abc123", "3", "nes") != a


@pytest.mark.parametrize("bad", ["A", "a-b", "a_b", "x" * 17, "../x", " "])
def test_instance_ids_are_validated(bad):
    with pytest.raises(ValueError, match="invalid instance id"):
        instances.normalize_instance(bad)


def test_allocate_picks_smallest_free_id():
    assert instances.allocate([]) == "1"
    assert instances.allocate([{"instance": "1"}, {"instance": "3"}]) == "2"
    assert instances.allocate([{"instance": "1"}, {"instance": "2"}]) == "3"


def test_template_id_only_for_templates_directory(tmp_path):
    assert instances.template_id(tmp_path / "templates" / "01-nes" / "gamecomposer.yml") == "01-nes"
    assert instances.template_id(tmp_path / "mine" / "gamecomposer.yml") == ""


def test_non_default_storage_lives_under_gamecomposer_instances(tmp_path):
    declared = tmp_path / "data" / "saves"
    assert instances.storage_path(tmp_path, declared, "1") == declared
    assert instances.storage_path(tmp_path, declared, "2") == (
        tmp_path.resolve() / ".gamecomposer" / "instances" / "2" / "data" / "saves"
    )


# --- runtime --------------------------------------------------------------

def test_up_new_runs_the_same_manifest_twice_with_distinct_ports(kiri, tmp_path):
    manifest = make_project(tmp_path)
    first = api.execute(manifest, "up", ("nes",))
    second = api.execute(manifest, "up", ("nes",), new_instance=True)
    assert second.splitlines()[0] == "instance: 2"
    assert len(kiri.running()) == 2
    listed = json.loads(api.execute(manifest, "instances"))
    assert [(r["instance"], r["service"]) for r in listed] == [("1", "nes"), ("2", "nes")]
    ports = {r["hostPort"] for r in listed}
    assert len(ports) == 2  # Kiri assigns each instance its own host port
    assert all(r["url"] in first + second for r in listed)
    run_args = [c for c in kiri.calls if c[0] == "run"]
    assert all("127.0.0.1::8080" in c for c in run_args)  # never a fixed host port


def test_labels_carry_identity_for_listing(kiri, tmp_path):
    manifest = make_project(tmp_path / "templates", "07-demo")
    api.execute(manifest, "up", ("nes",), new_instance=True)
    (record,) = json.loads(api.execute(None, "ls"))
    assert record["instance"] == "1"
    assert record["manifest"] == str(manifest.resolve())
    assert record["name"] == "07-demo"
    assert record["template"] == "07-demo"
    assert record["project"] == runtime._project_id(manifest)
    assert record["state"] == "running" and record["url"].startswith("http://127.0.0.1:")


def test_new_instance_uses_its_own_save_directories(kiri, tmp_path):
    manifest = make_project(tmp_path)
    api.execute(manifest, "up", ("nes",))
    api.execute(manifest, "up", ("nes",), new_instance=True)
    mounts = [[a for a in c if a.startswith("type=bind") and "/gamecomposer/saves" in a] for c in kiri.calls if c[0] == "run"]
    assert mounts[0] != mounts[1]
    assert "/.gamecomposer/instances/2/data/saves" in mounts[1][0]


def test_down_one_instance_leaves_the_others_running(kiri, tmp_path):
    manifest = make_project(tmp_path)
    api.execute(manifest, "up")
    api.execute(manifest, "up", new_instance=True)
    api.execute(manifest, "up", new_instance=True)
    assert len(kiri.running()) == 6
    out = api.execute(manifest, "down", instance="2")
    assert "snes: removed" in out and "nes: removed" in out
    remaining = json.loads(api.execute(manifest, "instances"))
    assert sorted({r["instance"] for r in remaining}) == ["1", "3"]
    assert all(r["running"] for r in remaining)


def test_stop_a_dependent_does_not_stop_its_dependency(kiri, tmp_path):
    manifest = make_project(tmp_path)
    api.execute(manifest, "up")
    pid = runtime._project_id(manifest)
    api.execute(manifest, "stop", ("snes",))
    assert kiri.running() == [f"gc-{pid}-nes"]


def test_stop_dependency_with_running_dependent_is_refused(kiri, tmp_path):
    manifest = make_project(tmp_path)
    api.execute(manifest, "up")
    with pytest.raises(RuntimeError, match="active dependents remain: snes"):
        api.execute(manifest, "stop", ("nes",))


def test_logs_for_one_service_only_reads_that_service(kiri, tmp_path):
    manifest = make_project(tmp_path)
    api.execute(manifest, "up")
    out = api.execute(manifest, "logs", ("snes",), instance="1")
    assert out.startswith("--- snes ---") and "--- nes ---" not in out


def test_status_is_per_instance(kiri, tmp_path):
    manifest = make_project(tmp_path)
    api.execute(manifest, "up", ("nes",), new_instance=True)
    api.execute(manifest, "up", ("nes",), new_instance=True)
    api.execute(manifest, "stop", ("nes",), instance="1")
    assert api.execute(manifest, "status", ("nes",), instance="1") == "nes: exited"
    assert api.execute(manifest, "status", ("nes",), instance="2").startswith("nes: running http://127.0.0.1:")


def test_two_projects_with_the_same_service_names_are_independent(kiri, tmp_path):
    a = make_project(tmp_path, "alpha")
    b = make_project(tmp_path, "beta")
    api.execute(a, "up", ("nes",))
    api.execute(b, "up", ("nes",))
    api.execute(a, "down")
    (left,) = json.loads(api.execute(None, "ls"))
    assert left["name"] == "beta" and left["running"]


def test_new_instance_rejected_outside_up(kiri, tmp_path):
    manifest = make_project(tmp_path)
    with pytest.raises(ValueError, match="only be created by up"):
        api.execute(manifest, "down", new_instance=True)


def test_ls_survives_a_client_restart_because_it_reads_kiri(kiri, tmp_path):
    manifest = make_project(tmp_path)
    api.execute(manifest, "up", ("nes",))
    api.execute(manifest, "up", ("nes",), new_instance=True)
    # a fresh call holds no in-process state; the list comes from Kiri labels
    assert len(json.loads(api.execute(None, "ls"))) == 2


def test_legacy_container_without_instance_label_is_instance_one():
    info = {"Name": "/gc-aaaaaaaaaaaa-nes", "Id": "f" * 64,
            "Config": {"Labels": {"gamecomposer.managed": "true", "gamecomposer.project": "aaaaaaaaaaaa",
                                  "gamecomposer.service": "nes"}},
            "State": {"Status": "running", "Running": True},
            "NetworkSettings": {"Ports": {"8080/tcp": [{"HostPort": "5000"}]}}}
    record = instances.record(info)
    assert record["instance"] == "1" and record["manifest"] is None
    assert record["url"] == "http://127.0.0.1:5000/" and record["containerPort"] == 8080


def test_template_05_uses_publishable_network_for_browser_player():
    manifest = Path(__file__).parents[2] / "templates" / "05-nes-no-network" / "gamecomposer.yml"
    service = yaml.safe_load(manifest.read_text())["services"]["nes"]
    runtime._capability_check("nes", service)
    assert service["network"]["mode"] == "bridge"


# --- CLI ------------------------------------------------------------------

def test_cli_new_and_instance_flags(kiri, tmp_path, monkeypatch, capsys):
    manifest = make_project(tmp_path)

    def run(*argv):
        monkeypatch.setattr(sys, "argv", ["gamecompose", "--no-open", "-f", str(manifest), *argv])
        return cli.main()

    assert run("up", "nes") == 0
    assert run("--new", "up", "nes") == 0
    assert "instance: 2" in capsys.readouterr().out
    assert run("ls") == 0
    table = capsys.readouterr().out
    assert "INSTANCE" in table and "gc-" in table and table.count("running") == 2
    assert run("-i", "2", "down") == 0
    assert "nes: removed" in capsys.readouterr().out
    assert run("--json", "ls") == 0
    assert [r["instance"] for r in json.loads(capsys.readouterr().out)] == ["1"]
    assert run("--new", "down") == 2
