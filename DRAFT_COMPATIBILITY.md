# Draft compatibility: workflow files and speech boundaries

This pass imports original draft behavior into the current app first. SkellMind, broad knowledge and model training were deferred by the owner. No original drafts were removed.

## Import a draft workflow

In **Workspace → Practice → Review draft workflows**, pick the existing JSON file. The reader recognizes:

- **Opensky, Draft 1:** the original object mapping workflow names to arrays of command lines. Source `app/workflows.js`, SHA-256 `94a4eb8cf3b0d77f9cdb4254f6738a61bf568d698071a0d94fffd710e67dbd06`.
- **Opendive, Draft 3:** version 1 with a `workflows` array of named records and `lines`. Source `src/core/workflows.ts`, SHA-256 `4d893120f6b3f15c2f56ae10745bdb650292f9cb23d1b1e4d3c1b9e4062837d9`.

The review lists how many can move into the simulator and which step first prevented migration. Supported steps can be loaded and prepared for local rehearsal or explicitly saved as a new template. Unsupported entries are not partially flattened, executed, or sent to Python or a model. The original files are unchanged. The importer intentionally leaves live waits, desktop actions, and private literal text out of the simulated path. It is not full live-workflow compatibility.

## Draft 2 speech boundary

In **Workspace → Studio**, select WAV A and choose **Find regions in A**. Draft 2's adaptive noise floor, hysteresis and timing are ported from `Sources/OpenSkydive/SpeechBoundary.swift` (SHA-256 `b20229143239e28e25619bb4086cd138af9bfd494e411244a0eaed8655b07c22`). It uses ~10 ms RMS windows to reject short clicks and reports the measured last active sample window, not the later silence decision point. The local worker scans the left channel or mono and reports time ranges. This ports the detector, not the Mac microphone, recorder, transcription, or command endpoint; energy-based regions may include non-speech.

## Tests

43 automated tests passed (31 Node, 12 Python). A live Chromium smoke at mobile width passed both legacy formats, field-bound simulation, unsupported command refusal, and speech region timestamps using a synthetic WAV. It exercised the real Workspace and local worker. Physical Windows and FL Studio remain unverified. The import coverage ledger still has open gates for native overlays, live replay, voice device integration, platform clients, and other draft features.

See [screenshot privacy](SCREENSHOT_PRIVACY.md) for the Draft 3 PNG blackout port.
