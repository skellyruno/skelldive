# SkellDive import progress: practice and local context

The six original drafts remain private and recoverable. This checkpoint adds active, tested behavior on top of the floating Windows desktop preview. It does not claim full parity.

| Source lane | Integrated in this pass | Still separate |
| --- | --- | --- |
| Draft 1 Opensky and Draft 3 Opendive | Named templates saved on disk for the synthetic Practice board. A template can be loaded after the server restarts and rehearsed with separately entered fields. The Draft 3 completion verifier remains active. | Native workflow recording, waits under live capture and deterministic live replay. Old live workflows are not accepted as simulation templates. |
| Draft 2 OpenSkydive | Practice Coach callouts position around buttons instead of overlaying the controls. In a crowded layout, the hint falls back below the controls. | AppKit overlay, macOS voice/device path and Windows screen overlay. |
| Draft 4 LocalDive | Prior grammar and targeting references unchanged. | Model calibration still needs the exact supported model and independent fixtures. |
| Draft 5 Freefall | Prior Python runtime and safe support report stay wired. | Companion-client and real host/voice parity. |
| Draft 6 Altitude | Local AI context keeps complete recent question/reply pairs under a bounded UTF-8 estimate and clears without writing chat history. | Native Swift engine, on-disk prompt cache, model execution comparison and structured actions. |

Templates are local to the computer and contain only printable names and validated board steps. Field values remain in the UI, never in stored templates. No user template is run when loaded. The explicit delete button requires confirmation. The Coach only sees the synthetic board.

## Provenance

- Named persistence was adapted from Draft 1 `app/workflows.js` and Draft 3 `src/core/workflows.ts`, restricted to the existing synthetic board grammar.
- Coach placement adapts Draft 2 `Sources/OpenSkydive/AnnotationLayout.swift` (SHA-256 `2476e67f01aaf932ac9aaac7f6723b849ce93b201d1614ba6baf9d57ac5f2234`).
- Context window adapts Draft 6 `Sources/AltitudeCore/Context.swift` (SHA-256 `4ce9a926f882bb5993d5b95eb6001019aeb36136c923c9cf9923375f5a92239b`). Evicted turns are dropped here rather than summarized.

## Performance

The local guide index precomputes posting weights, accumulates scores without per-hit Counter misses, and caches up to 128 typo lookups per index. One Linux microbenchmark comparing source `5fa8376` with this pass (5-run medians; exact returned results agreed):

| Input | Before | After |
| --- | ---: | ---: |
| Bundled-guide exact queries | 8.71 µs | 4.90 µs |
| Larger synthetic catalog, exact queries | 1,462 µs | 759 µs |
| Larger synthetic catalog, repeated typo queries after warm-up | 9,823 µs | 196 µs |

Run `python benchmark_index.py /path/to/baseline/core.py` from the current source directory with the baseline checkout and its assets intact. Cold typo lookups still scan vocabulary. These are retrieval-only figures, not startup, model, or DAW performance.

## Verified and open

19 Node and 12 Python tests passed. Real Chromium at mobile width tested the Coach, template save, backend restart, load, field binding, simulation and delete, with no field values stored. The generated desktop preview reuses the checksummed Electron and embedded Python inputs. Physical Windows launch, FL Studio, native UI Automation, microphone and live workflow validation are still open.

See [next Studio QA checkpoint](STUDIO_QA.md) for local A/B analysis and static VST3 verification.

See [draft compatibility](DRAFT_COMPATIBILITY.md) for original workflow formats and the Draft 2 speech-boundary port.

See [screenshot privacy](SCREENSHOT_PRIVACY.md) for the Draft 3 PNG blackout port.

Draft 3’s OCR word boxes now drive explicit screenshot-redaction suggestions from a matching local TSV. See [sidecar compatibility and limits](SCREENSHOT_PRIVACY.md#draft-3-compatibility-search-an-existing-ocr-sidecar).

Draft 3’s minimal helper environment now protects the Desktop launcher’s Python service. See [Desktop backend environment](DESKTOP.md#desktop-backend-starts-with-a-minimal-environment).

## Draft 4: local model readiness check

**Local AI → Check local models** now distinguishes a reachable Ollama with listed models, an empty local catalog, an unreachable service and an unusable reply. It leaves an explicitly entered model unchanged. This ports the measured-versus-not-checked reporting rule from Localdive's `src/localdive/doctor.py` (SHA-256 `576187dcf9ad14c10b879f0352d362cceeffc634de4be56de5ae75136b107781`), restricted to the installed catalog on loopback. It does not run or download models, probe the desktop, or report raw errors. Installed is not inference-tested.

53 automated checks passed (39 Node, 14 Python). The authenticated app API exercised a real local HTTP fixture for valid inventory, filtering, empty catalog, invalid and oversized replies, redirect refusal and connection refusal. Native Windows and Ollama inference remain unverified.

Chromium at 390px exercised all four UI statuses with intercepted catalog responses, verified stale suggestions are cleared and preserved an explicit model selection.

## Larger import pass: floating bar and transcript review

- **Draft 1:** The floating bar opens without taking focus on Windows; when you explicitly show it from the tray or shortcut, it can still take focus. Adapted the non-activating reveal in Opensky `app/visibility.js` (SHA-256 `ed560c5bd60b3b6b707f0cb505a1fe710d02ddc6424dd71679badfb759d6129f`). No window watching or capture was added.
- **Draft 2:** Practice → Try a voice transcript lets you paste text and preview request, ignore or stop. Adapted OpenSkydive `Sources/OpenSkydive/SpeechIntent.swift` (SHA-256 `59298912a10fafc9fa644ba927ef6198dfae3c32119b02e0462e2370a47bbb9e`) including whole-word wake addressing, polite requests and explicit stop phrases, with a separate simulated push-to-talk mode. It neither recognizes audio nor routes text to the command engine. No microphone, locale auto-detection, speaker identification or live voice dispatch is included.

56 automated checks passed (42 Node, 14 Python). Chromium verified the transcript preview at 390px, state clearing on exit, and no transmission of transcript text. The Windows focus behavior was tested against a mocked window; actual Windows launch is unverified.

The Practice importer now has a [bulk migration and export round trip](DRAFT_COMPATIBILITY.md#consolidate-compatible-workflows-in-one-pass). Full draft parity is still open.

Draft 3 and Draft 5 support-text privacy now share the Studio file-review workflow with Draft 3 screenshot privacy. See [local support text review](SCREENSHOT_PRIVACY.md#local-support-text-review-drafts-3-and-5).

Practice can now [combine several source template files in one review](DRAFT_COMPATIBILITY.md#combine-separate-template-files-into-one-library) and download one portable library without local installation.

The active app flow and across-draft coverage are now indexed together in [One SkellDive workflow](UNIFIED_WORKFLOW.md).

## Faster cold guide indexing

The existing local guide index uses ASCII lowercasing only when it is equivalent to the original LocalDive character folding; other text still takes the original normalization path. Index construction also reuses identical term weights and keeps document, posting, and tie order. The foreground Workflow and deferred-index behavior do not change.

Linux CPython 3.12.16, 32 alternating index builds against `bc27ecd`, with exact document/posting and posting-order comparison:

| Fixture | Median before → after | p95 before → after |
| --- | ---: | ---: |
| Bundled guides, 14 documents | 1.205 → 0.589 ms | 1.744 → 0.918 ms |
| Bundled guides plus 9,000 synthetic sections | 375.341 → 157.122 ms | 432.942 → 200.258 ms |

Reproduce with `python benchmark_index.py /path/to/bc27ecd/core.py --build`. This times only the in-memory index build, not disk reads, Python launch, Windows, or the entire first answer. 58 Node checks and 23 Python checks passed, including new equality tests for ASCII and non-ASCII text, split guides, and repeated weights.
