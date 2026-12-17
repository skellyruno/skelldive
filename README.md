# SkellDive | Floating desktop preview

Extract the entire **desktop** preview ZIP to a writable folder, then open **SkellDive.exe**. It starts a floating bar and opens the full Workspace in an embedded desktop window, not your default browser. The original browser preview remains separate. Quit stops the local Workspace service; separate agent consoles remain independent. No installer is needed. This unsigned desktop preview has not been run on Windows. See [desktop guide and qualification](DESKTOP.md).

Knowledge, Practice, Studio and local Desktop commands need no model. Try Skell Master crackling, windows, inspect 1, focus 1 or open VST3. On Windows, the list also offers Inspect and Review focus; switching still requires confirmation. Personal notes are optional UTF-8 Markdown in runtime/personal.md. Enter reload to refresh. Keep notes below 64 KiB for the inherited redaction limit.

For Local AI, run Ollama locally on port 11434 and select an installed offline model. For Desktop screen tasks use a vision model. Voice also requires a Whisper-compatible service at 127.0.0.1:8178/v1. No weights or model servers are bundled. Close sensitive windows. Screen previews still send screen images to the selected service. Only use trusted offline servers. Run records can contain typed text in %LOCALAPPDATA%/SkellDive/runs. Live input requires confirmation in a console. Switch to the target within five seconds. Esc twice requests a stop. Use a disposable desktop for initial qualification.

In **Practice**, Load example → Prepare board run → fill the project name → Run on board. This uses a simulated Title/Star/Color board with named text inputs and assertions; it never controls your desktop. Exported steps do not include bound values. In **Studio**, inspect mono or stereo 16/24/32-bit integer and 32-bit float WAVs, or inspect PE32+ VST3 binaries. WAV measurements are sample peak and related sample-domain metrics, not LUFS or true peak.

For source development run python app.py with Python 3.12+ from this directory. See HANDOFF.md and ROADMAP.md for scope and remaining work. Run python import_drafts.py PATH_TO_ORIGINAL_ZIP to recover all six original trees privately. Never publish the recovery directory.

Run preview regressions with `node --test test_practice.js test_studio.js` (Node 20+) and `python -m unittest test_preview`. See [the current coverage ledger](CONSOLIDATION.md) before interpreting a preserved module as a working feature.

See [the latest import and benchmark checkpoint](IMPORT_PROGRESS.md) for named Practice templates, Coach hints, and bounded local context.

See [Studio WAV comparison and plugin checks](STUDIO_QA.md) for local A/B analysis and static VST3 verification.

See [draft compatibility](DRAFT_COMPATIBILITY.md) for original workflow formats and the Draft 2 speech-boundary port.

See [screenshot privacy](SCREENSHOT_PRIVACY.md) for the Draft 3 PNG blackout port.
