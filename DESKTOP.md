# SkellDive floating desktop preview

Extract the complete Windows x64 ZIP into a writable folder and open **SkellDive.exe**. This package opens a floating SkellDive bar in a desktop window. It does not launch the system browser. Use the skull to drag the bar, **Ask** for local guides, or **▦** to open the full Workspace (Knowledge, Desktop, Practice, Studio, Local AI). The Workspace is an embedded Chromium window, not a native rewrite of the existing web UI. **Ctrl+Shift+Space** toggles the bar when Windows accepts the shortcut; otherwise use the tray or keep the bar open. The shortcut does not type or click in other apps.

## What was actually imported

- **Draft 1 Opensky:** exact floating-bar bounds logic and styles, checked against the archive bytes recorded in `desktop/draft-imports.json`. The layout, draggable anchor, expanding result sheet and show/hide shortcut are wired to SkellDive's existing local backend. The original preload, providers, voice capture and live control worker were not copied into this shell.
- **Draft 2 OpenSkydive:** the existing simulated Title/Star/Color board remains in the Workspace. The original SwiftUI/AppKit panel and voice/audio adapter are still macOS-specific.
- **Draft 3 Opendive:** completion evidence is now visible on the practice board. It reports passed assertions or changed fields, not success when an action made no observable change. It is not enabled for live replay.
- **Draft 4 LocalDive:** the existing multilingual local grammar, target helpers and reference fixtures remain. No model calibration/grounding execution or orchestration parity claimed.
- **Draft 5 Freefall:** `support report` works from the bar or Workspace. It emits fixed runtime metadata and capability labels only, with no paths, identities, logs, prompts, screenshots or transfer.
- **Draft 6 Altitude:** existing in-memory text context and streaming output remain. Native engine, offline speech and structured action streams are not integrated.

## Build and test

Node tests: `node --test desktop/test_desktop.js test_practice.js test_practice_verify.js test_studio.js`. Python tests: `python -m unittest test_preview test_diagnostics`. For development, run Electron against `desktop/` with the repository-local Python service available (`SKELLDIVE_DEV_PYTHON` is an optional Linux dev override). The old developer browser entry point `python app.py` still works. The desktop shell launches the service with `--no-browser`.

`desktop/package_windows.py` packages the official Electron 45.8.1 Windows x64 release, exact reviewed source, and the prior portable embedded Python runtime. Supply the exact revision and the runtime ZIP's verified SHA-256. The packager validates the Electron upstream checksum, member integrity, local-app bytes and x64 PE type and ships Electron license notices. The older portable browser-based ZIP is not this build.

## Qualification and cleanup

First Windows check: with your DAW open, run the complete ZIP, drag the bar, search for a guide, open Workspace, toggle the shortcut, use the tray recovery path, and Quit. No default browser should open. Next check high DPI, a second monitor, Windows denied-focus responses, and explicit focus review. Keep screen/voice/automation checks separate.

The source uses an isolated renderer and narrow IPC. No new permission or live executor was enabled. Real Windows execution and the full Electron shell remain unverified from this Linux environment. The virtual display could be started over local TCP, but Electron's process-singleton socket was blocked by the workspace. Source, payload and simulated UI checks are not a replacement for that host run.

Preserve the original private archives until each capability has a verified replacement and an original copy can still be recovered. No draft is eligible for retirement as a whole yet. Build archives, private captures, personal notes and old draft trees do not belong in the public product branch. See [consolidation coverage](CONSOLIDATION.md).

Renderer smoke: `CHROMIUM_BIN=/path/to/chromium node desktop/test_renderer.cjs` (requires Playwright). Verified the real renderer and Python service with a simulated Electron IPC bridge: local search, expansion request, review cancellation, and Workspace action. This is not a test of window placement, tray behavior or the installed desktop hotkey.

See [the latest import and benchmark checkpoint](IMPORT_PROGRESS.md) for named Practice templates, Coach hints, and bounded local context.

### Desktop backend starts with a minimal environment

The Electron launcher now ports Draft 3 Opendive's `minimalChildEnv` policy from `src/core/scrub.ts` (source SHA-256 `8c6328d38729263ec75102bb4232eec589225d42f5bab71b8cfe58c330a0dc34`). The Python service receives only the OS paths, locale, and session values needed for the portable Desktop preview. Arbitrary provider credentials, proxy settings, and Python injection flags are no longer inherited. The allowlist is case-insensitive on Windows and no arbitrary variable prefix is allowed. This is a launch boundary, not log scrubbing or a full process sandbox; it changes no standalone or legacy launch route.

A real Linux child-process regression confirmed that the authenticated local Python service starts while synthetic credentials and `PYTHONPATH` are absent. Windows variable casing and known folder paths are covered by a unit test. 51 automated tests passed (39 Node, 12 Python); native Windows remains unverified.

### Check bundled offline files before testing chat or voice

In Desktop Workspace → Workflow → Offline chat and voice setup, choose **Check bundled files**. Chat and speech are reported separately. The check looks only for the expected nonempty regular engine and model files, via the Desktop bridge, and does not expose their paths. A missing file should be recovered from the complete compatible portable ZIP, not from an arbitrary download. File presence does not verify the package hash, model integrity, runtime libraries, inference, device access, or Windows compatibility. No model, microphone, network request or background scan is started by this check.

64 Node tests passed, including real filesystem fixtures for missing, empty and incomplete bundles. Chromium exercised the UI with a mocked Desktop bridge, including missing and present states, retry after failure, and no model requests. An exact packaged Windows inference test remains separate.

### Check the Windows packaging inputs without building

From the reviewed source checkout, run the same tool with its no-output preflight mode:

```text
python desktop/package_windows.py --check-inputs --electron ELECTRON_X64_ZIP --runtime PRIOR_RUNTIME_ZIP --runtime-sha256 KNOWN_RUNTIME_SHA256 --engines PINNED_ENGINE_DIRECTORY
```

The original `SkellDive-Windows-x64-Preview.zip` is the portable Python runtime input recorded by the `5fa8376` desktop preview. Its verified archive SHA-256 is `331d94244bc53b69b38775ba3f0bd5cb64a9f8eefe24502a3c6344f3c1ced22e`. This input is the older browser preview, not the Electron ZIP or the finished app. The packager takes embedded Python from it, not its application code. Its Python runtime DLLs are not substitutes for the separately pinned offline-engine redistributables.

It reports every missing, unreadable or mismatched pinned input in one pass. Use the recorded, independently verified runtime hash, not a hash copied from an unknown ZIP. A successful input check does not inspect Windows execution, launch models, or create a package. The normal assembly command also requires the exact commit and an unused output path and still runs the source and archive checks. Assembly requires Windows with the x64 .NET Framework 4.x compiler and its UI Automation references. The requested output name appears only after compilation, archive verification, and hashing succeed. If another process already created that output, it is not overwritten.

### Recover pinned offline package inputs

To stage the 32 published engine inputs into a local cache, run this explicit developer command from the checkout. It downloads about 700 MiB, checks the vendor archives and each engine file, and preserves matching cached files on rerun. Use a local filesystem with hard-link support (for example NTFS on Windows or ext4 on Linux).

```sh
python desktop/stage_public_engines.py --engines ENGINE_CACHE
```

This only stages inputs. It does not install or launch a model, replace mismatched files, assemble a ZIP, or recover the custom Whisper executable. Supply that exact executable, the pinned Electron archive, and the prior Python archive before running package preflight.

The publisher metadata for these public inputs matches the pins used by this draft. After retrieval, still verify the downloaded bytes with packaging preflight.

| Input | Publisher source and recovery rule |
| --- | --- |
| llama.cpp b13415 Windows CPU x64 | [Official release](https://github.com/ggml-org/llama.cpp/releases/tag/b13415), asset `llama-b13415-bin-win-cpu-x64.zip`. GitHub's asset digest matches the recorded ZIP hash `88b4712f3c17cd609aa3da6d4a6e64dbf5e6feeb99fd37c801e082d7b1574bab`. Extract only the entries named by the engine pins and retain notices. |
| Qwen3-0.6B Q8_0 | [Pinned publisher file](https://huggingface.co/Qwen/Qwen3-0.6B-GGUF/blob/23749fefcc72300e3a2ad315e1317431b06b590a/Qwen3-0.6B-Q8_0.gguf). Verify its bytes against the `chat.gguf` pin after renaming. |
| Whisper base Q5_1 model | [Publisher file with matching SHA-256](https://huggingface.co/ggerganov/whisper.cpp/blob/0b364b566045a405be7225ee1e415a073e04da77/ggml-base-q5_1.bin). This publisher pointer is another revision with the same file digest, not a pin change. |

The four pinned VC145 DLLs match the [Microsoft desktop x64 redistributable VSIX](https://download.visualstudio.microsoft.com/download/pr/3984a6ef-2ffc-4c07-962e-bf9e9b862819/24a1c8dba0376d9b008ac2ba430d13c06664fc6f163511fd7866485030e289af/Microsoft.VC.14.51.CRT.Redist.X64.base.vsix), SHA-256 `24a1c8dba0376d9b008ac2ba430d13c06664fc6f163511fd7866485030e289af`. The package version is `14.51.36247`; its internal folder is `Contents/VC/Redist/MSVC/14.51.36231/x64/Microsoft.VC145.CRT/`. Stage only `msvcp140.dll`, `vcruntime140.dll`, `vcruntime140_1.dll`, and `vcruntime140_threads.dll` from that folder in the flat engine input directory. Each was verified against `desktop/engines.json`. The same folder number in an older package is not proof of matching bytes. No OneCore, debug, or other DLLs are needed from this archive.

The Whisper executable is a separate, locally built Windows x64 artifact; use the qualifying build's exact bytes or a toolchain that reproduces its digest. The pinned `Whisper-LICENSE.txt` matches OpenAI’s original Whisper MIT notice byte for byte; public staging fetches that exact notice. The separate `ggml-LICENSE.txt` also matches the pinned whisper.cpp source notice. Do not substitute a current binary or rewrite hashes to make preflight pass. The documented `2da40ec` packaged chat and sample transcription are historical evidence, not verification of the latest build or a physical microphone.

If you have the exact prior dual-engine portable ZIP, recover both pinned voice files offline without unpacking the application or making a network request:

```sh
python desktop/stage_public_engines.py --engines PINNED_ENGINE_DIRECTORY --voice-bundle PRIOR_DUAL_ENGINE_ZIP --voice-bundle-sha256 KNOWN_BUNDLE_SHA256
```

Use the prior ZIP's independently recorded digest (see the [8ed989c handoff](HANDOFF.md#windows-assembly-checkpoint-8ed989c)).
The command matches the outer ZIP and both file hashes against the reviewed
checkout, leaves existing files alone, and stages no other ZIP members.
Follow with the full package preflight. This does not recover either input
unless you already have a matching archive, and does not test Whisper.

If a trusted prior machine has the standalone binary rather than the full ZIP, use the exact cache pin. Stage the pinned Whisper license first:

```sh
python desktop/stage_public_engines.py --engines ENGINE_CACHE --voice-exe PATH_TO_PRIOR_WHISPER_CLI
```

This route does not download or execute anything. It validates the notice and the executable against the same manifest, refuses mismatches and leaves any existing different file intact. This is a recovery option, not a substitute for testing inference in the finished Windows app.

On Linux/Python 3.12.16, hashing while staging a synthetic 128 MiB stream reduced median copy-and-verify time from 126.95 ms to 107.07 ms (11 alternating trials per version after three warmups; every output independently matched the same digest). No network, Windows, engine performance or inference claim.
