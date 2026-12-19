# SkellDive Studio: release-check tools

Open **Workspace → Studio**. Compare two A/B WAV exports or inspect a Windows x64 VST3 binary. New work is a local product enhancement, not proof that an old-draft live feature was imported.

- **A/B WAV:** Export from the same timeline start with the same sample rate and channel count. See A/B peaks and RMS, level difference, raw and RMS-matched residual, and signed waveform similarity. Source files are unchanged. Unequal lengths use the shared prefix and are clearly labeled. The tool does not auto-align or resample, estimate LUFS/true peak, or say which sound is better.
- **Windows VST3:** Select the file in the bundle's `Contents/x86_64-win` directory. Verify the x64 PE DLL shape, resolve the named `GetPluginFactory` export to a local executable RVA, distinguish forwarded/invalid entries, list normal static import library names, and calculate SHA-256. This is triage only: the validator does not load code or prove the full bundle, delay-loaded dependencies, or FL Studio compatibility.
- **Padded PCM:** Analysis and A/B accept [WAVEFORMATEXTENSIBLE PCM](https://learn.microsoft.com/en-gb/windows-hardware/drivers/ddi/ksmedia/ns-ksmedia-waveformatextensible) with fewer valid bits than the 16-, 24- or 32-bit container. Single-file reports show both precisions and count full scale at the declared precision. Samples with nonzero padding are rejected.
- **Save evidence:** A successful analysis can be saved as a local text report. The report includes the visible measurements and limitations, not the source filename, path, audio or binary bytes. VST3 evidence includes its digest and static imports. Changing the inputs for an A/B or speech report clears the old result; cancellation, failure and leaving Studio remove the save action.
- **Responsive local analysis:** WAV reading, A/B calculations, static PE checks and hashing run in a dedicated worker. Cancel it or switch tabs without waiting for a whole file to be parsed. The files stay in the Workspace; no audio or binary bytes go to Python or to any website. A 12-byte header check rejects mislabeled or truncated RIFF files before reading either full A/B input. The full sample parser still validates accepted headers. These changes reduce unnecessary work, not a measured whole-app speedup.

## Evidence

Six added unit tests cover matched gain, polarity, rate/channel mismatch, silence, truncated or malformed PE structures, and forwarded exports. The existing suite brings this pass to **37 tests** (25 JavaScript and 12 Python). Chromium at mobile width passed real local worker tests for one WAV, aligned A/B, wrong-rate refusal, and an owned x64 VST3, with no upload. All five owned Foundry VST3s passed the new static factory check and exposed normal import names. No VST3 was loaded. Physical Windows, FL Studio, and full import parity remain open.

Run the Node test files with `node --test test_*.js desktop/test_desktop.js`. The optional browser smoke is `CHROMIUM_BIN=... SKELLDIVE_TEST_VST3=... node desktop/test_studio_workspace.cjs` with Playwright installed.

### Screenshot comparison scan

The LocalDive-style local comparison groups aligned 8-bit RGBA data into pixel words for equality. Exact comparison needs no per-channel math; tolerance mode tests RGB only for non-identical words and still counts alpha changes independently. Unaligned data keeps the scalar path.

Synthetic 1920×1080 Linux Node comparison against `d5050cd`, ten timed alternating runs after five warm-ups per pattern: identical pixels at tolerance 12 improved from 14.57 to 8.12 ms, sparse edits from 11.49 to 9.77 ms, and dense edits from 21.26 to 17.48 ms. Counts and rectangles matched in every case. These figures measure the pixel scan only, not PNG decoding, the Workspace, or Windows.

The WAV worker validates both RIFF envelopes before starting A/B reads. When a file has trailing bytes outside its declared RIFF envelope, single-file, speech-region and A/B analysis read only the declared envelope. The selected-file size cap and all chunk and format validation remain unchanged. The Chromium A/B fixture includes a trailer and checks the same gain-matched result and local report.


The single WAV/VST3 picker is visible and keyboard-focusable. Choosing a supported file starts the local check. A/B and speech use explicit buttons: missing files focus the requested picker, and invalid RIFF preflight in A/B identifies the side without including its filename. Tests use local synthetic WAVs only.

WAV, speech-region and static VST3 analysis stop after 30 seconds if a worker does not answer. No late result can be saved. The A/B selections stay available for retry; reopen the single-file picker to retry a WAV or binary analyzed on selection.
