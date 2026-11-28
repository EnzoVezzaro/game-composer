# End-to-end acceptance

The release claim is tied to a recorded run on a named host, runtime version, image digest, homebrew game, and controller. Store the manifest, asset checksum and provenance, command results, and observations together. Record graphics, audio, controls, and saves separately so a partial pass stays visible.

## Local play

1. Start on a clean supported host with the chosen runtime and a redistributable homebrew fixture. Run `config` and inspect the effective image, isolation, storage, and device requests. Confirm inspection starts no processes.
2. Run `up` for one service. Confirm `ps` reports it and `logs` identifies its output. Verify rendered frames, audible game audio, and gameplay input from the selected controller.
3. Create an in-game save, then run `stop`. Start again and load the save. Run `up` a second time and confirm there is still one running instance.
4. Run `down`. Verify the session's owned runtime objects are removed and the save still loads after a fresh `up`.
5. Repeat with two services, a declared dependency, and distinct saves and output assignments. Observe dependency startup and reverse shutdown order. Attempt to stop only a live prerequisite and confirm the request fails without changing state.
6. Run negative cases for a cyclic dependency, missing game asset, unsupported device capability, and a failed prerequisite. Record which services start and which errors appear. Confirm the failed prerequisite never starts its dependents.

## Desktop and web

Open the same registered project from both apps. Preview and launch via one surface, observe live state and logs via the other, then stop. Confirm opening a project leaves it stopped and an unauthorized browser session cannot start, stop, or read logs.

For browser play, run the game on the host and play from a separate device. Record browser, network, resolution, frame rate, and latency measurement method. Verify video, audible audio, controller response, reconnect behavior, and input release on disconnect. Publish measured median and tail latency with the target agreed for that host and network. A dashboard or HTTPS link provides control-plane evidence only.
