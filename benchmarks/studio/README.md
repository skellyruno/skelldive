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
