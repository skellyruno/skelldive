"""Inventory the private archive locally. Emit aggregate evidence, never source text."""
import argparse
from collections import Counter
import hashlib
from pathlib import Path
import re
from zipfile import ZipFile

EXPECTED = "e3c4a79b24aa277740614f194cf2fb01dc543a7da7335e712d0aa90e04269eaf"
DRAFTS = ("Opensky", "OpenSkydive", "Opendive", "LocalDive", "Freefall", "Altitude")
SIZES = (528, 185, 171, 259, 747, 28)
GROUPS = {
    "Voice": "speech|voice|whisper|transcrib|microphone",
    "Annotations": "overlay|annotat|highlight|pointing",
    "Accessible labels": "accessibility|uiautomation|exactlabel|axuielement",
    "Context": "conversation|history|contextwindow|chat",
    "Practice": "workflow|replay|practice",
    "Review": "verif|review|approv|consent",
    "Privacy": "redact|privacy|secret|password",
    "Launcher": "shortcut|hotkey|tray|menubar",
}
TEXT = set(".py .swift .rs .js .ts .md .c .cpp .cs .tsx .m .html .kt".split())


def examine(archive):
    with archive.open("rb") as source:
        if hashlib.file_digest(source, "sha256").hexdigest() != EXPECTED:
            raise ValueError("Expected the original inner ZIP")
    totals, counts = Counter(), Counter()
    with ZipFile(archive) as z:
        for entry in z.infolist():
            if entry.is_dir():
                continue
            data = z.read(entry)  # Verify CRC even for assets.
            match = re.search(r"(?:^|/)skelldivedraft([1-6])/(.+)", entry.filename)
            if not match:
                raise ValueError("Unexpected archive layout")
            draft = int(match[1]) - 1
            totals[draft] += 1
            path = match[2].lower()
            if Path(path).suffix not in TEXT:
                continue
            lane = "test" if "test" in path else "doc" if path.endswith(".md") else "source"
            text = path + " " + data.decode("utf8", "ignore").lower()
            for group, pattern in GROUPS.items():
                if re.search(pattern, text):
                    counts[draft, group, lane] += 1
    if tuple(totals[i] for i in range(6)) != SIZES:
        raise ValueError("Incomplete inventory")
    print("# Private draft inventory\n")
    print("Verified inner archive SHA-256 `" + EXPECTED + "`. Read all 1,918 files with CRC checks.")
    print("Each cell counts matching source / test / documentation files. Matches overlap and are leads for review, not port or test counts. Test paths contain test, docs are remaining Markdown files. See UNIFIED_WORKFLOW.md for actual implementations and limits.\n")
    print("| Draft | Files | " + " | ".join(GROUPS) + " |")
    print("| --- |" + " ---: |" * (len(GROUPS)+1))
    for i, draft in enumerate(DRAFTS):
        cells = ["/".join(str(counts[i, group, lane]) for lane in ("source","test","doc")) for group in GROUPS]
        print(f"| {draft} | {totals[i]} | " + " | ".join(cells) + " |")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    examine(parser.parse_args().archive)
