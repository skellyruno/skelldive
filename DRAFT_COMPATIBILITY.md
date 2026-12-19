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

## Consolidate compatible workflows in one pass

Practice can now **Save all compatible** after reviewing an Opensky or Opendive export. It validates every proposed saved entry again on the local server, skips duplicate names without overwriting, and reports exact added, duplicate and conflicting counts. Command capitalization alone does not make a different template, but named inputs such as `{{Vocal}}` and `{{vocal}}` remain distinct. The stored source is not rewritten. Unsupported entries remain in their original file and are never run. Capacity is checked before writing; if a write fails during the request, newly written entries from that request are rolled back. This is not a cross-process transaction or a crash-recovery journal.

Filter saved templates by name as the library grows. **Export saved templates** downloads a version-1 workflow file that can be reviewed and restored the same way. It includes template names and board steps, not local IDs, entered values, logs, private audio, or desktop actions. Export prompts for confirmation, and the result is plaintext.

60 automated tests passed (42 Node, 18 Python). At 390px, Chromium exercised preview of a mixed archive, one-request import, search, downloaded JSON, and idempotent re-import through the real loopback API. No original draft files were modified. This finishes a portability path for the Practice subset, not parity for all six drafts. Native Windows remains unverified.

### Combine separate template files into one library

In **Practice → Review draft workflow files**, select multiple Opensky, Opendive or SkellDive exports together. **Download combined library** writes a single portable, version-1 JSON file with individually selectable templates. Compatible copies with the same name and action sequence are deduplicated; differing templates with the same name get a numbered suffix. The review shows unsupported entries, unreadable files and entries over capacity. It never overwrites original files or executes commands. **Save all compatible** is optional and keeps previously saved names.

The file picker accepts up to 16 source files, 64 KiB each, with as many as 64 compatible templates in one output. Merge runs in the browser; local saving sends only the validated Practice subset to the loopback service. Live workflows and entered values are not included. The six-draft source archive includes workflow code and fixtures, not the owner's per-user saved workflow catalogs.

65 automated checks passed (47 Node, 18 Python). Chromium verified selecting both original formats together, deduplication, numbered conflict names, and downloading and re-importing the real combined JSON without sending imported text to the server. Windows remains unverified.
