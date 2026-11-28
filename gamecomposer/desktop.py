"""Small Tk desktop client for the Game Composer host API.

The UI deliberately delegates all parsing and lifecycle behavior to
``gamecomposer.api.execute`` so the CLI and desktop use the same contract.
"""

from __future__ import annotations

import json
import queue
import sys
import threading
import webbrowser
from pathlib import Path

try:
    from tkinter import BOTH, END, LEFT, RIGHT, X, Y, Listbox, StringVar, Text, Tk, filedialog, messagebox, ttk
except ImportError as exc:  # Python distributions may omit the optional Tcl/Tk bindings.
    _tkinter_error: ImportError | None = exc
else:
    _tkinter_error = None

from .api import execute


ACTIONS = ("config", "up", "status", "logs", "stop", "down")


def main() -> int:
    if _tkinter_error is not None:
        print(
            "Game Composer Desktop needs Python built with Tk support "
            "(the tkinter module and Tcl/Tk libraries).",
            file=sys.stderr,
        )
        return 1

    root = Tk()
    root.title("Game Composer")
    root.geometry("920x680")
    root.minsize(680, 460)

    manifest = StringVar(value=str(Path.cwd() / "gamecomposer.yml"))
    status = StringVar(value="Choose a manifest to inspect the project.")
    result_queue: queue.Queue[tuple[str, str, str]] = queue.Queue()
    busy = False

    outer = ttk.Frame(root, padding=14)
    outer.pack(fill=BOTH, expand=True)

    ttk.Label(outer, text="Game Composer", font=("TkDefaultFont", 18, "bold")).pack(anchor="w")
    ttk.Label(
        outer,
        text="Open a project, validate its Kiri environment, and launch or stop its game session.",
    ).pack(anchor="w", pady=(2, 12))

    file_row = ttk.Frame(outer)
    file_row.pack(fill=X)
    ttk.Label(file_row, text="Manifest").pack(side=LEFT, padx=(0, 8))
    path_entry = ttk.Entry(file_row, textvariable=manifest)
    path_entry.pack(side=LEFT, fill=X, expand=True)

    def choose_manifest() -> None:
        selected = filedialog.askopenfilename(
            parent=root,
            title="Open Game Compose manifest",
            filetypes=(("Game Composer YAML", "gamecomposer.yml *.yaml *.yml"),
                       ("JSON", "*.json"), ("All files", "*")),
        )
        if selected:
            manifest.set(selected)
            run_action("config")

    browse_button = ttk.Button(file_row, text="Browse…", command=choose_manifest)
    browse_button.pack(side=LEFT, padx=(8, 0))

    body = ttk.Panedwindow(outer, orient="horizontal")
    body.pack(fill=BOTH, expand=True, pady=12)

    service_panel = ttk.Frame(body, padding=(0, 0, 12, 0))
    output_panel = ttk.Frame(body)
    body.add(service_panel, weight=1)
    body.add(output_panel, weight=4)

    ttk.Label(service_panel, text="Services", font=("TkDefaultFont", 11, "bold")).pack(anchor="w")
    ttk.Label(service_panel, text="Select one or more; none means all.").pack(anchor="w", pady=(2, 6))
    service_list = Listbox(service_panel, selectmode="extended", exportselection=False, height=14)
    service_scroll = ttk.Scrollbar(service_panel, orient="vertical", command=service_list.yview)
    service_list.configure(yscrollcommand=service_scroll.set)
    service_list.pack(side=LEFT, fill=BOTH, expand=True)
    service_scroll.pack(side=RIGHT, fill=Y)

    ttk.Label(output_panel, text="Result", font=("TkDefaultFont", 11, "bold")).pack(anchor="w")
    result_frame = ttk.Frame(output_panel)
    result_frame.pack(fill=BOTH, expand=True, pady=(6, 0))
    output = Text(result_frame, wrap="word", state="disabled", undo=False)
    output_scroll = ttk.Scrollbar(result_frame, orient="vertical", command=output.yview)
    output.configure(yscrollcommand=output_scroll.set)
    output.pack(side=LEFT, fill=BOTH, expand=True)
    output_scroll.pack(side=RIGHT, fill=Y)

    action_row = ttk.Frame(outer)
    action_row.pack(fill=X, pady=(0, 8))
    action_buttons: list[ttk.Button] = []

    def set_output(text: str) -> None:
        output.configure(state="normal")
        output.delete("1.0", END)
        output.insert("1.0", text)
        output.configure(state="disabled")

    def selected_services() -> tuple[str, ...]:
        return tuple(service_list.get(i) for i in service_list.curselection())

    def update_service_names(raw: str) -> None:
        try:
            document = json.loads(raw)
            services = document.get("services", {})
            if not isinstance(services, dict):
                return
            previous = set(selected_services())
            service_list.delete(0, END)
            for name in services:
                service_list.insert(END, name)
            for index, name in enumerate(services):
                if name in previous:
                    service_list.selection_set(index)
        except (json.JSONDecodeError, AttributeError, TypeError):
            # Runtime responses for non-config actions are not manifest data.
            return

    def set_busy(value: bool) -> None:
        nonlocal busy
        busy = value
        state = "disabled" if value else "normal"
        path_entry.configure(state=state)
        browse_button.configure(state=state)
        for button in action_buttons:
            button.configure(state=state)
        for button in action_buttons:
            if button.cget("text") == "config":
                button.configure(state="disabled" if value else "normal")

    def run_action(action: str) -> None:
        nonlocal busy
        if busy:
            return
        path = manifest.get().strip()
        if not path:
            messagebox.showerror("Manifest required", "Choose a manifest file first.", parent=root)
            return
        names = () if action == "config" else selected_services()
        status.set(f"Running {action}…")
        set_busy(True)

        def work() -> None:
            try:
                value = execute(path, action, names=names)
                result_queue.put((action, str(value), ""))
            except Exception as exc:  # keep worker errors visible without killing the UI
                result_queue.put((action, "", f"{type(exc).__name__}: {exc}"))

        threading.Thread(target=work, name=f"game-composer-{action}", daemon=True).start()

    for action in ACTIONS:
        button = ttk.Button(action_row, text=action, command=lambda a=action: run_action(a))
        button.pack(side=LEFT, padx=(0, 6))
        action_buttons.append(button)

    ttk.Label(outer, textvariable=status, relief="sunken", anchor="w", padding=(6, 4)).pack(fill=X)

    def poll_results() -> None:
        try:
            while True:
                action, value, error = result_queue.get_nowait()
                set_busy(False)
                if error:
                    status.set(f"{action} failed")
                    set_output(error)
                else:
                    status.set(f"{action} completed")
                    set_output(value)
                    if action == "up":
                        urls = [line.split()[-1] for line in value.splitlines() if "http://127.0.0.1:" in line]
                        if urls:
                            webbrowser.open(urls[0])
                    if action == "config":
                        update_service_names(value)
        except queue.Empty:
            pass
        root.after(100, poll_results)

    root.protocol("WM_DELETE_WINDOW", root.destroy)
    root.after(100, poll_results)
    root.mainloop()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
