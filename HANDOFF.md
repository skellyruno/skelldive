# SkellDive engineering handoff | 2026-12-17

See the Windows import update in UNIFIED_WORKFLOW.md for offline chat, voice, Practice, accessible highlighting and new package inputs. PREVIEW-BUILD.txt inside the extracted package identifies its exact source revision. The following portable checkpoint is historical.

The preceding portable Windows checkpoint is source commit 82216514870cb0ed26ac51cc300d116d3294cb26, ZIP SHA-256 53ebee49a81fb9b279a8b290525db404e8a80b55ee205ec21af78f1058e65e06. Use [the current capability ledger](UNIFIED_WORKFLOW.md) and [the Windows traces](benchmarks/windows/README.md) for the current state. The entries below that predate this build are historical.

## Latest portable checkpoint: Studio review, 2026-12-19

The commit introducing this checkpoint on draft PR #1 passed **882 Linux checks** (104 JavaScript, Node 24.24.0; 778 Python, Python 3.12.16 and pytest 8.4.2) and all eight Chromium 131 flows listed below. Studio coverage includes exact opaque PNG export without altering surrounding fixture pixels, cancellation with no late download, keyboard OCR review with undo, and rejection of malformed UTF-8 or mismatched TSV page records. The worker and review tests use synthetic files, not private screenshots.

The original six-draft inner ZIP matched the inventory SHA-256 and passed CRC verification again. Full behavior parity is not established. No new Windows build: the pinned Whisper executable is still missing. Physical Windows and FL Studio were not tested. See [one workflow and capability ledger](UNIFIED_WORKFLOW.md).

## Verified consolidation checkpoint 2026-12-19

Source `ea6be5445ffcf85ff55c94c7a1cb0629c527cc8a`, draft PR #1. Linux validation passed **873 checks** (97 JavaScript with Node 24.24.0; 776 Python with Python 3.12.16 and pytest 8.4.2) and eight Chromium 131 flows: draft import, image privacy, offline setup, launcher renderer, still comparison, Studio, unified Workspace, and Practice persistence. These use synthetic files or loopback and mocked platform bridges where applicable.

The original six-draft inner ZIP matched the existing inventory digest and passed all 1,918 file CRCs. That verifies the preserved inputs, not full behavior parity. The [earlier checkpoint](https://github.com/skellyruno/skelldive/blob/42c71a5f66ce3ce6c9f907867a9f69e2508d34b8/HANDOFF.md#verified-consolidation-checkpoint-2026-12-19) covers the prior baseline.

- **Workflow:** One editable request, then choose, review, and act explicitly. Single WAV or VST3 requests focus a visible picker. Mixed Studio requests leave the tool choice open. No file is selected or read by routing.
- **Practice and draft review:** Review reasons are shown by position, without names or private commands. Invalid UTF-8 does not silently change names. OpenSkydive arrows connect control edges on the simulated board; transcript follow-up review uses explicitly simulated context only.
- **Studio:** Screenshot comparison can reuse a changed region and save a local report without pixels or names. WAV A/B reports a mismatched tail separately from the common range, and identifies missing or malformed inputs by side. Stereo speech boundary detection measures both channels. The mono metrics pass was 29–46% faster on synthetic Linux inputs with identical outputs; see [the benchmark](benchmarks/studio/README.md). Those measurements are not end-to-end app timings.

Continue from [the current capability ledger](UNIFIED_WORKFLOW.md), not the archived file count or the historical table below. No new Windows package was produced: the exact pinned `whisper-cli.exe` is still missing. Native Windows microphone, shortcuts, tray, mixed DPI, FL Studio and performance remain unverified. Keep the originals outside Git and leave the PR in draft.

## Continuation prompt

> Continue draft PR #1 on feature/windows-preview. Recheck the remote head and preserve newer work. Read the capability list and Windows benchmark notes before changing the app. Run the exact portable executable on Windows with physical microphone, shortcut, tray, multiple monitors, mixed DPI and a long session. Trace first guide, Workspace open, WAV A/B and exit, with separate Python and Electron CPU and memory measurements. Keep the same hardware, builds and synthetic fixtures for before/after, report regressions and retain raw evidence. Continue original-draft ports through the existing Workspace, starting with a verified offline speech runtime that returns editable text for review. Preserve the private drafts, old workflows and user data. Leave the PR in draft and deliver a complete portable x64 build with the exact source revision and SHA-256.

## Authority and recovery

The empty public repository was initialized with 753084f. Continue on feature/windows-preview. Do not merge until qualified. The private source package contains the active code and private-drafts/skelldive/skelldivedraft1 through 6. All 1,918 original files were extracted and read back against the original ZIP. private-drafts/SHA256.json enumerates each. Recovery is independent of the active modules. Keep private drafts, captures, recordings, personal notes and logs out of Git. The supplied ZIP omits several original root build manifests. Do not infer that each draft is independently buildable.

## Historical integration ledger

This table describes the early preview, not the latest ports. Use UNIFIED_WORKFLOW.md for present coverage.

| Draft | Used by the preview | Still outside the unified Windows path |
|---|---|---|
| 1 Opensky, 528 files | Shortcut map, Windows chord lookup, control-label filtering | Electron floating bar, coach, overlay, hotkey, native control worker, exact targeting, multilingual speech routing, recording, workflow fields, waits, assertions and deterministic replay, account/settings screens, model downloads and updater |
| 2 OpenSkydive, 185 | Practice and confirmation design adapted | Swift panel and practice desktop, exact accessible label execution, Canopy, Dexter, Glass, model process, voice boundary and level UI, annotation layout, display lifecycle and Mac tests |
| 3 Opendive, 171 | Small-region change detection adapted into draft 5, expiring numbered window selection | Screen secret-field mask, OCR, target-local stale checks, native bridge, platform key vault, island UI, mobile remote, full duplex, workflow verifier, model discovery and signed packaging |
| 4 LocalDive, 259 | Seven-language command grammar, targeting helpers, position answer parser, accessibility types | Grounding model execution and calibration, accessibility traversal parity, safety policy reconciliation, model adapters, overlay, duplex daemon, hotkeys, MCP and Hermes |
| 5 Freefall, 747 | Python engine imported, capture, action dispatch, provider registry, local decider, tasks, interrupts, voice and screen CLI through agent.py | Original companion apps, Swift and Rust clients, full MCP dependencies, provider account UI, live server clients, signed update chain, native installer and complete test matrix. Retained modules do not imply supported UI paths. |
| 6 Altitude, 28 | Adapted rolling context compaction and incremental output | Swift runtime, streamed structured actions, disk cache, screen drawing, CLI backends, offline speech binaries, benchmarks and full agent parity |

All unlisted files in the recovery manifest are preservation-only unless exercised by active imports. No exhaustive behavioral parity audit was completed. Browser workflows export, import and simulate steps. Desktop handoff sends task text to the planner. It does not guarantee exact replay. The original preview used typed window commands; the [current pass](CONSOLIDATION.md) added a reviewed clickable list while keeping those commands. Knowledge is curated retrieval, not training. Personal notes are excluded from the desktop worker's bundled guide. The speech backend is optional. The original preview UI opened in the system browser. The in-progress desktop lane embeds the existing Workspace alongside a floating bar; see [desktop handoff](DESKTOP.md).

## Verification and failures

Linux x64 Chromium exercised knowledge, cancellation, simulation, WAV correlation, PE inspection, missing local model and mobile width. Python tests used a copied Windows TCP fixture because Unix socket creation failed here. For reproduction, run the commands in verify-suite.sh in a scratch directory with tests and clients from draft 5 and the active source in SkellDive. The untouched original harness failed on unavailable sockets. A copied harness initially selected the wrong platform and test paths. After correction the first two selections passed 1,690 and 288 tests respectively, 12 skipped. Draft 4 grammar passed 725. These counts exclude later overlapping reruns. No physical Windows, FL Studio, live model, microphone, full screen action, native UIA, hotkey, audio device, multi-monitor, installer, signing or independent security qualification. No private audio was processed. Do not treat sample peak as true peak or the PE name check as host validation.

benchmark.txt gives synthetic timings from bench.py on Linux. Equal and changed grayscale thumbnail MAD were compared with Pillow ImageStat. The first equality optimization slowed changing frames to 0.70x and was replaced by a difference bounding box and one histogram. Search compares equivalent pretokenized scoring on 14 guides and 3,000 synthetic rows. No assistant-wide speed claim.

## Build notes

Portable build used CPython 3.13.12 Windows amd64 embedded distribution, the wheels recorded in windows-requirements.txt installed directly in runtime, the active scripts beside pythonw.exe and the launcher one level above. Generate skelly.ico from the base64 PNG in emblem.b64 with Pillow sizes 16,32,48,64,128. Use Zig 0.13.0 cc -target x86_64-windows-gnu -Os -s -Wl,--subsystem,windows launcher.c launcher.rc -o SkellDive.exe. Inspect PE subsystem, resources and imports. Runtime dependencies and upstream license notices must travel with the application. Review third-party attribution and redistribution before commercial release. The public branch contains selected source and notices. The private package preserves original trees.

Final combined rerun after the frame comparison change included CLI refocus tests. 2,074 passed, 12 skipped, one pytest dependency warning. With 725 separate grammar tests the total is 2,799 passed.

The original test totals above are historical. See [current verification and coverage](CONSOLIDATION.md) for this pass.

The desktop preview uses the Electron packaging path in [DESKTOP.md](DESKTOP.md); the historical Zig launcher is not its Windows entry point. No original draft was removed.

## Windows assembly checkpoint 8ed989c

The portable build at 8ed989ceadf481a144d9113a64bec10bb88657a0 contains both offline models. SHA-256 cf10e5f627a24e887799b1d35695282f588b8a6cac6e8a6ded464a4b53f80412. The standalone archive checker found 998 entries and 86 x64 PE files. It verifies paths, architecture and hashes, not every runtime behavior. From a checkout with matching build pins, run `python desktop/check_portable.py PATH_TO_ZIP 8ed989ceadf481a144d9113a64bec10bb88657a0 --sha256 cf10e5f627a24e887799b1d35695282f588b8a6cac6e8a6ded464a4b53f80412`. This reads the archive without extracting or running it, checks every file's ZIP CRC, and compares the packaged engines to the checkout's pins rather than trusting the embedded manifest alone. For a different build, use that build's exact revision, pins and expected ZIP digest. A pass does not establish runtime behavior.

The later packaged sample-transcription checkpoint `2da40ecc5339d0215d83155851f4536e18a3d300`
pins the same `whisper-cli.exe` SHA-256 as this branch. Its extracted executable is
another recovery candidate, not an available artifact or a substitute for the
full portable ZIP preflight. Verify the executable against `desktop/engines.json`
before staging it and use a physical Windows host for new runtime qualification.


The Windows package compiles desktop/InspectControls.cs with the .NET Framework 4 x64 compiler, WindowsBase, UIAutomationClient, UIAutomationTypes and System.Web.Extensions. The runtime needs Windows .NET Framework 4.x. The packaged path calls this child with the reviewed handle and PID. The PowerShell fallback stays available for source checkouts without the compiled helper. Both paths require the old snapshot to remain current, exclude password fields and never invoke a control. The compiled walker uses cached UI Automation properties and limits traversal to 450 controls within the selected process.

The [inventory](DRAFT_INVENTORY.md) is reproducible with desktop/audit_drafts.py and the original inner ZIP outside Git. Its counts are for navigation only. See [the capability ledger](UNIFIED_WORKFLOW.md) for active routes, original sources, limits and qualification tasks. Do not upload source archives, personal guides, recordings or user note stores.

## Stop checkpoint 2026-12-17

Integrated remote dfc342c and compact launcher cfa2c80. Icon expands to the bar. Ctrl+D toggles recording, Ctrl+Alt+V is push-to-talk, Ctrl+Shift+M collapses and Ctrl+W hides. Review editable transcripts before submission. The integration gained 859 portable checks and eight Chromium flows at 1261e33; this was not a Windows runtime test. Earlier portable a9a8da6 predates it.

Imports remain incomplete. Resume with the six private originals outside Git and UNIFIED_WORKFLOW.md. Draft 2 quoted chains, two-target arrows and clear marks now run in the synthetic Practice board only. The OpenSky coach now has three synthetic steps with progress and back/skip/next. Workflow offline setup now offers a skip directly to synthetic Practice without starting a model or microphone. Compare remaining draft setup capabilities to the current ledger; do not wire the coach to live desktop actions. Keep desktop approval explicit. Finish imports before running suites, then improve performance and retest the clean extracted package. Hardware, mixed DPI and FL Studio remain unqualified. Keep PR 1 draft.
