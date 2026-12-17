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
