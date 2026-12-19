# Studio WAV A/B with silence before the take

Run a reproducible compute-only benchmark, not an audio fidelity or UI latency test:

```sh
git show 9971d15e83a0e41c75fe862c9641ed0ed0d81ff2:studio.js > /tmp/skelldive-before.cjs
node benchmarks/studio/leading_silence.cjs /tmp/skelldive-before.cjs
```

32-second synthetic stereo float WAVs at 48 kHz, 4 warmups per implementation, then 14 alternating-order samples per case. The script asserts equal report fields before timing. Measured Linux Node medians:

| Case | Before | After |
| --- | ---: | ---: |
| Exact 2× gain ratio, 2 seconds of shared silence | 127.1 ms | 88.3 ms |
| Different waveform with the same shared silence | 128.5 ms | 124.1 ms |
| Exact 2× gain ratio, no shared silence | 89.4 ms | 85.4 ms |

The exact binary-scale shortcut accepts shared digital zeros while finding a gain candidate, but a one-sided sample or a later mismatch disables it. Different signals still get direct residual subtraction. No private audio, browser startup timing, file I/O, or Windows measurement is included.

## Single-file mono measurements

```sh
git show 0bda23c933236e578a232e9204fd19461edfd328:studio.js > /tmp/skelldive-mono-before.cjs
node benchmarks/studio/mono_scan.cjs /tmp/skelldive-mono-before.cjs
```

The mono scanner no longer accumulates right-channel or cross-channel statistics. On Linux, Node 24.24.0, for synthetic 120-second 48 kHz WAVs (six warmups and 15 alternating trials per version), compute-only medians were:

| Encoding | Before | After |
| --- | ---: | ---: |
| 16-bit PCM | 107.75 ms | 57.70 ms |
| 24-bit PCM | 155.97 ms | 111.27 ms |
| 32-bit float | 156.01 ms | 96.94 ms |

Every measured report was field-for-field identical to baseline. These are not Windows, file-load, or end-to-end UI measurements.

## Blackout bitmap mask

```sh
git show d904eb3477f0da817cea1425fccc4e46b8e89071:image_privacy.js > /tmp/skelldive-blackout-before.cjs
node benchmarks/studio/blackout_union.cjs /tmp/skelldive-blackout-before.cjs
```

A 2048 × 2048 synthetic aligned pixel buffer on Linux (Node 24.24.0; three warmups then eleven alternating trials per version): one rectangle 2.602 → 0.478 ms; 24 overlapping rectangles 64.009 → 1.578 ms. All output bytes matched the original algorithm. This measures the pixel mask only; it excludes decode, display, encoding, disk and Windows.

### WAV activity span scan

Compare against 7e14c310 using `speech_scan.cjs /path/to/baseline/speech_boundary.js`.
An optional fixture argument (`1i`, `1f`, `2i`, `2f`) isolates each combination
in a fresh Node process. Linux Node 24.24.0, synthetic 60-second 48 kHz clips,
three warmups and nine alternating timed pairs. All returned fields matched exactly.
Median compute times (before → after): stereo PCM16 7.36 → 3.95 ms;
mono PCM16 6.38 → 6.57 ms; mono float32 6.02 → 6.67 ms;
stereo float32 7.44 → 7.88 ms. The fast path is only for parsed stereo
integer PCM. These timings exclude I/O, rendering, and Windows.
