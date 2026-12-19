"""Interactive SkellDive desktop worker. Separate terminal owns approvals and Esc."""
import os
import sys
from pathlib import Path
from core import ROOT, Index

def main():
    import argparse
    p=argparse.ArgumentParser(prog='SkellDive')
    p.add_argument('--model',required=True)
    p.add_argument('--voice',action='store_true')
    p.add_argument('--live',action='store_true')
    p.add_argument('--task')
    a=p.parse_args()
    for key in list(os.environ):
        if key.upper().startswith(('FREEFALL_', 'OLLAMA_')) or key.upper().endswith('_PROXY'):
            del os.environ[key]
    data=Path(os.environ.get("LOCALAPPDATA",Path.home()))/"SkellDive"
    data.mkdir(parents=True,exist_ok=True)
    os.environ["FREEFALL_DATA_DIR"]=str(data)
    os.environ["FREEFALL_RUNS_DIR"]=str(data/"runs")
    from freefall.cli import main as run
    from freefall.brain.loop import Brain
    Brain.skell_index = Index((ROOT/'knowledge.md').read_text('utf8'))
    print('SkellDive | Local screen agent | Esc twice to stop live input')
    print('Screen frames and task go to Ollama. Use a local vision model only. Run records stay on disk.')
    args=['run','--config',str(ROOT/'local.toml'),'--provider','ollama:'+a.model,'--decider','local',
          '--stt','whisper-local','--capture-backend','mss','--max-turns','8','--live' if a.live else '--dry-run']
    if a.voice:
        args.append('--voice')
    else:
        args+=['--text',a.task or input('Task > ')]
    if sys.platform=="win32":
        import winfocus, time
        from freefall.act import focus
        from freefall.safety import terminal
        front=winfocus.make()
        focus.make_front_app=lambda:front
        from freefall.act import windows
        original=windows.WindowsBackend
        class GuardedWindows(original):
            def post(self,event):
                if event.kind not in ("mouse_up","key_up","sleep"):
                    current=front.front_pid()
                    if not current or (current & ((1<<64)-1))==front.console:
                        raise RuntimeError("No target window or agent terminal in focus")
                super().post(event)
        windows.WindowsBackend=GuardedWindows
        def switch():
            print("Switch to your target window now. Capture starts in five seconds.",flush=True)
            time.sleep(5)
            target=front.front_pid()
            if not target or target&((1<<64)-1)==front.console:
                raise SystemExit("Select a different target window first.")
        if a.live:
            if terminal.ask_line("Type live to allow mouse and keyboard input > ").strip()!="live":
                return 1
            args.append("--yes-live")
        switch()
    return run(args)

if __name__=='__main__':
    try:
        sys.exit(main())
    finally:
        if sys.platform=="win32" and sys.stdin.isatty():
            input("Session ended. Press Enter to close.")
