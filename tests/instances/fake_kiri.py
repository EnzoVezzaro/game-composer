"""In-memory stand-in for the subset of the Kiri CLI the runtime calls."""

from __future__ import annotations

import itertools
import json
import subprocess


class FakeKiri:
    def __init__(self):
        self.containers: dict[str, dict] = {}
        self.calls: list[tuple[str, ...]] = []
        self._ids = itertools.count(1)
        self._ports = itertools.count(49000)

    def __call__(self, _base, *args, check=True, timeout=240):
        self.calls.append(args)
        handler = getattr(self, "_" + args[0].replace("-", "_"))
        code, out, err = handler(list(args[1:]))
        if check and code:
            raise RuntimeError(f"fake kiri failed: {err}")
        return subprocess.CompletedProcess(args, code, out, err)

    # --- commands -------------------------------------------------------
    def _run(self, args):
        name, labels, publish = None, {}, None
        index = 0
        while index < len(args):
            arg = args[index]
            if arg == "--name":
                name = args[index + 1]; index += 2; continue
            if arg == "--label":
                key, _, value = args[index + 1].partition("="); labels[key] = value; index += 2; continue
            if arg == "--publish":
                publish = args[index + 1]; index += 2; continue
            if arg in {"--detach", "--init"}:
                index += 1; continue
            if arg.startswith("--"):
                index += 2; continue
            break
        if name in self.containers:
            return 1, "", f"Conflict. The container name {name} is already in use"
        ports = {}
        if publish:
            container_port = publish.rsplit(":", 1)[1]
            ports[f"{container_port}/tcp"] = [{"HostIp": "127.0.0.1", "HostPort": str(next(self._ports))}]
        self.containers[name] = {
            "Id": f"{next(self._ids):012x}" + "0" * 52, "Name": "/" + name,
            "Config": {"Labels": labels, "Image": args[index] if index < len(args) else ""},
            "State": {"Status": "running", "Running": True},
            "NetworkSettings": {"Ports": ports},
        }
        return 0, self.containers[name]["Id"], ""

    def _find(self, ref):
        for name, info in self.containers.items():
            if ref == name or info["Id"].startswith(ref):
                return name
        return None

    def _container(self, args):
        assert args[0] == "inspect"
        refs = [a for a in args[1:] if a not in {"--format", "json"}]
        found = [self.containers[n] for n in (self._find(r) for r in refs) if n]
        if not found:
            return 1, "[]", "Error: No such container: " + " ".join(refs)
        return (0 if len(found) == len(refs) else 1), json.dumps(found), ""

    def _ps(self, args):
        filters = [args[i + 1] for i, a in enumerate(args) if a == "--filter"]
        rows = []
        for info in self.containers.values():
            labels = info["Config"]["Labels"]
            ok = all(labels.get(f.split("=", 2)[1]) == f.split("=", 2)[2] for f in filters)
            if ok and ("-a" in args or info["State"]["Running"]):
                rows.append(info["Id"][:12])
        return 0, "\n".join(rows) + ("\n" if rows else ""), ""

    def _stop(self, args):
        name = self._find(args[-1])
        self.containers[name]["State"] = {"Status": "exited", "Running": False}
        self.containers[name]["NetworkSettings"]["Ports"] = {}
        return 0, name, ""

    def _start(self, args):
        name = self._find(args[-1])
        self.containers[name]["State"] = {"Status": "running", "Running": True}
        return 0, name, ""

    def _rm(self, args):
        del self.containers[self._find(args[-1])]
        return 0, "", ""

    def _logs(self, args):
        name = self._find(args[-1])
        if not name:
            return 1, "", "No such container"
        return 0, f"log line from {name}\n", ""

    def running(self):
        return sorted(n for n, i in self.containers.items() if i["State"]["Running"])
