# SkellDive consolidation checkpoint

This continues the existing Windows preview at `e28f0ff`. All six private source trees were checked in place: 1,918 entries passed ZIP CRC validation. The table separates recovered files from behavior wired into the preview. Only reviewed source is in this public branch; the original archive and personal material stay private.

| Draft | Archive files | Active or adapted behavior | Still outside the verified preview |
| --- | ---: | --- | --- |
| 1 Opensky | 528 | Shortcut map; control-label filtering; named inputs and assertion rules adapted into the simulated board | Native overlay and hotkey, recording/voice routes, exact-target live replay, model settings and updater |
| 2 OpenSkydive | 185 | Title/Star/Color practice-board behavior ported from the Swift concept; separate local board state and explicit assertions | Swift panel, pointing and overlay UI, native accessibility/voice, display lifecycle and Mac tests |
| 3 Opendive | 171 | Existing small-region change detection; fresh numbered desktop windows now clickable with reviewed focus | OCR, screen masking, native bridge, mobile, voice duplex and verifier-backed live workflow |
| 4 LocalDive | 259 | Grammar and target helpers; all 725 grammar fixtures pass | Grounding model/calibration, overlay, device-level accessibility and integration parity |
| 5 Freefall | 747 | Existing engine and Windows worker retained; original console entry points unchanged | Companion clients, production installer, complete live/voice/model/host verification |
| 6 Altitude | 28 | Existing rolling context and streamed text | Full Swift runtime, action streaming, drawing, disk cache, offline speech and benchmark parity |

A path-normalized Git-blob comparison against the baseline found 6 exact files from draft 4 and 106 from draft 5. This is a lower bound on direct copies, not a count of imported features; rewrites and files under other paths do not match this check. Full cross-platform and behavioral parity remains open. Do not import private data or enable another executor to close the ledger.

## This pass

- **Practice:** Named input is bound only after parsing. It cannot add another command. State changes and expectations are deterministic; the first failure names the step. Existing general text simulation and export/import remain separate from this board. Desktop handoff still sends task text for separate review, not deterministic live replay.
- **Desktop:** Clickable list uses a server-issued snapshot identifier; stale button requests are refused. The second focus confirmation is expiring and one-use. Token-scoped cancellation cannot clear a newer confirmation. The UI receives labels, not process identifiers or native handles. Real Windows focus and UI Automation still require testing.
- **Studio:** PCM and 32-bit float checks cover per-channel sample peaks, RMS, full-scale counts, crest factor, DC offset, balance and correlation. Float overs are retained. Invalid chunks and non-finite float samples fail closed. No file upload, modification or audio playback. This is not a LUFS/true-peak meter.
- **Performance:** Cache the page and scripts at service startup, removing two file reads plus decode/substitution/encode per page request. On this Linux machine, a microbenchmark of preparing the same HTML measured a median **221.3 µs** per cached-filesystem render versus **0.03 µs** to return cached bytes (7 × 5,000 iterations; exact bytes). That is not startup time, HTTP latency, or model throughput.

## Verification

Linux: 8 JavaScript unit tests, 3 authenticated-loopback HTTP tests, and 725 existing grammar tests passed. A real Chromium smoke at 390×844 exercised the Practice workflow, Clear, 32-bit float WAV import, Desktop's Linux fallback, and Exit with zero page errors. Windows focus behavior was simulated in HTTP tests; no physical Windows, FL Studio, live model, full Windows packaging, or signing was verified. The earlier portable ZIP is not this commit.

## Desktop follow-up

The [desktop preview](DESKTOP.md) wires the Draft 1 floating bar, Draft 3 practice verifier and Draft 5 support report into active product routes. The older test totals above describe their stated source pass, not Windows desktop execution. There is no full six-draft parity claim and no original draft has been retired.

See [the latest import and benchmark checkpoint](IMPORT_PROGRESS.md) for named Practice templates, Coach hints, and bounded local context.

See [draft compatibility](DRAFT_COMPATIBILITY.md) for original workflow formats and the Draft 2 speech-boundary port.
