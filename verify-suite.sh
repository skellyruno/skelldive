#!/bin/bash
set -eu
# Run on disposable copies only. tests and clients are from draft 5.
sed -i 's/if sys.platform != "win32":/if False:/' tests/ws_test_server.py
sed -i 's/if sys.platform == "win32":/if sys.platform in ("win32", "linux"):/' tests/test_instant.py
PYTHONPATH=SkellDive timeout 420 python -m pytest -q --tb=short tests/test_{instant*,commands,windows_input,windows_control,windows_display,windows_hook,redact,vad*,safety_tasks_capture,gate_floor,gate_quit_close,gate_fast_path,gate_preview,gate_rust_dialog,gate_round*,gate_focus_holds,gate_self_launch,gate_typed_line,gate_bypasses,stream_repeats,mss_capture,coordinates,elements,gate_never_laxer,gate_parity_fixture,planner_repeats,cli_capture_loss,voice_partial_cancel,voice_decision_errors,voice_startup,voice_session_errors,voice_snapshots,stale_voice,voice_e2e,act,frames_held,app_notes,task_asked,task_failure_messages,task_note_ack,task_updates,cli_refocus}.py >/tmp/validated 2>&1
