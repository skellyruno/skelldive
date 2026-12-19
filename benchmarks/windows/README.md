# Windows benchmark

Run from a disposable extracted portable build. The benchmark drives the actual SkellDive.exe using Playwright Core. Both versions use Electron 45.8.1, CPython 3.13.12, Windows x64 build 26300, the same Ryzen 5 3450U machine, the same staging path and the same fixture recipe. The checkout holding the driver can differ from the source revision built into the executable. The baseline used the untouched app sources from 2c7b750.

Setup: put Playwright Core 1.66.0 in a scratch directory and point NODE_PATH at its node_modules. Append the following synthetic guides to a disposable copy of the release runtime/knowledge.md. This checks a large, synthetic search index. The production optional personal.md format and size limit are unchanged.

```powershell
$runtimeGuide = './runtime/knowledge.md'
$base = Get-Content -LiteralPath $runtimeGuide -Raw -Encoding utf8
$docs = for ($i=0; $i -lt 9000; $i++) {
  "# skbenchmarkproject$i`nSynthetic project guide $i has step skbenchmarkoption$i and identifier skbenchmarkartifact$i.`n"
}
Set-Content -LiteralPath $runtimeGuide -Value ($base+"`n"+($docs -join "`n")) -Encoding utf8NoBOM
$env:SKELLDIVE_BENCH_LARGE_GUIDES = '1'
node path/to/desktop/benchmark_windows.cjs ./SkellDive.exe ./results.json SOURCE_COMMIT_SHA 7
node path/to/desktop/summarize_windows.cjs ./results.json
```

Each trial starts a fresh process and browser profile. Windows filesystem caches were uncontrolled. Reopen, tool switches, and spaced project queries are warm operations within that process. The first Workspace measurement comes after the first bar query, so it excludes the case where Workspace itself starts Python. The typo loop uses 12 distinct queries and asserts the intended result. The A/B input is synthetic stereo PCM16 with an exact 2× gain relationship. The driver also generates 1 MiB and 96 MiB file pairs. Non-gain-only residual correctness has separate regression coverage.

Timing is wall-clock from the Playwright driver and includes automation and rendering overhead. Tool-switch time includes two animation callbacks, which imposes a ~33 ms floor on this display. Electron telemetry samples CPU, working set and idle CPU. It excludes the Python sidecar and starts after the debugger attaches. Working sets are summed across reported processes and can double-count shared pages. CPU time is cumulative core time rather than wall time. The model endpoint is outside these timings. The cancellation test uses a separate local fixture, with no live-model throughput claim. With seven process launches, nearest-rank p95 is the largest observation. Treat it as directional rather than a release gate.

The rejected range-read experiment is retained in the raw data. It replaced two bulk reads with many synchronous Blob slices and significantly increased wall time on Windows. The final code restores bulk asynchronous reads and keeps the exact one-scan cases. This retains the original two-file allocation for large comparisons.

[Summary](summary.txt) and the compressed JSON captures cover the baseline, lifecycle batch, rejected WAV experiment and final build. The final set preserves three original trials and four resumed trials. The first attempt stopped when the driver tried to switch tools before Workspace registered its UI handlers. The resumed driver checks that the handlers can run before starting the tool-switch timer. The first three trials and their outliers remain in the final summary.

## Cold Workspace before guides

Run the separate scenario against the same disposable Windows package and fixture policy:

```powershell
node path/to/desktop/benchmark_windows.cjs ./SkellDive.exe ./workspace-first.json SOURCE_COMMIT_SHA 7 --workspace-first
node path/to/desktop/summarize_windows.cjs ./workspace-first.json
```

Each sample uses a fresh process and profile; OS caches are uncontrolled. The driver waits for the visible bar, opens Workspace without a guide call, waits for the visible Workflow shell, then types and verifies text in the task box without submitting. It reports launch to usable bar, usable bar to cold Workspace, and launch to usable cold Workspace. It skips the guide and WAV scenarios rather than mixing their samples. Keep these results separate from the guide-first baseline and record the tested ZIP SHA-256 and its PREVIEW-BUILD.txt with new measurements.

Linux harness checks verify trial ordering and old summary compatibility. They do not establish Windows timings; rerun both scenarios on the same Windows machine to compare.

## Import checkpoint

The five process launches in import-before.json.gz use the portable 8221651 application. Three launches in import-merged.json.gz use 8ed989c on the same Windows host, synthetic index, working directory and 1/96 MiB pairs. See import-summary.txt. Both sets use the guide-first scenario. The old driver predates the scenario field. No trials were trimmed. Windows filesystem caches, background compilation and CPU load were uncontrolled. Separate system snapshots showed 100% load during parts of qualification. This is a small, noisy comparison. It includes a 16.96 second launch and an 8.89 second exit. Do not claim uniform performance gains from these runs.

The later driver sets --skelldive-bench-trace in its isolated profile. The executable reports Python process creation and readiness from the same start timestamp. The ready interval includes spawn. Index measurements are nested within the first search. They use Python process CPU and wall clocks, so wall minus CPU is only a rough indicator of waiting. Memory is the Python process working set, separate from Electron. The Python idle sample includes two diagnostic requests. Renderer load starts after BrowserWindow construction and ends on loadURL resolution. The Playwright timer additionally includes UI readiness and visibility. Teardown measures closing the sidecar input through child close. It is part of the full quit interval. Benchmark metadata includes no task text, tokens, audio, windows or file names. Plain launches do not write trace files.

The failed synchronous Blob slice experiment remains in rejected-range-read.json.gz. The import batch retains bulk WAV reads. The later leading-silence change in Studio is computational and does not reintroduce synchronous range reads.
