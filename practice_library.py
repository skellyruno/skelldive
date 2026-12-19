"""Local practice templates, adapted from Opensky and Opendive workflows.

Bound values are never written. Storage accepts only synthetic board commands.
"""
import json
from functools import lru_cache
import os
import re
import tempfile
import threading
import unicodedata
import uuid
from pathlib import Path

MAX_TEMPLATES = 64
KEY = re.compile(r"[0-9a-f]{32}")

@lru_cache(maxsize=1)
def practice_syntax():
    spec = json.loads(Path(__file__).with_name('practice_syntax.json').read_text('utf8'))
    step = re.compile("|".join(spec['steps'].values()), re.IGNORECASE | re.ASCII)
    return spec, step


class TemplateError(ValueError):
    pass


def normalize_template(name, source):
    if not isinstance(name, str) or not isinstance(source, str):
        raise TemplateError("Enter a template name and steps.")
    name = name.strip()
    if not 1 <= len(name) <= 48 or any(unicodedata.category(c).startswith("C") for c in name):
        raise TemplateError("Use a printable name up to 48 characters.")
    steps = [part.strip() for part in source.split(";")]
    spec, command = practice_syntax()
    if len(source) > spec['maxSource'] or not 1 <= len(steps) <= spec['maxSteps']:
        raise TemplateError("Use 1–40 board steps.")
    for i, step in enumerate(steps, 1):
        if not command.fullmatch(step):
            raise TemplateError(f"Step {i} is not a board template command. Use named fields, not literal text.")
    return name, "; ".join(steps)


def template_steps_key(source):
    """Compare validated commands without changing case-sensitive field names."""
    steps = []
    for step in source.split(";"):
        command, marker, field = step.strip().partition("{{")
        steps.append(command.lower() + marker + field)
    return tuple(steps)


def default_directory():
    root = os.environ.get("LOCALAPPDATA") if os.name == "nt" else os.environ.get("XDG_DATA_HOME")
    root = Path(root) if root and Path(root).is_absolute() else Path.home() / ".local" / "share"
    return root / "SkellDive" / "practice-templates"


class PracticeLibrary:
    def __init__(self, directory=None):
        self.directory = Path(directory) if directory is not None else default_directory()
        self.lock = threading.RLock()

    def _files(self):
        if not self.directory.is_dir():
            return []
        return sorted(p for p in self.directory.glob("*.json") if KEY.fullmatch(p.stem))

    def list(self):
        with self.lock:
            entries = []
            for p in self._files()[:MAX_TEMPLATES]:
                try:
                    if p.is_symlink():
                        continue
                    with p.open("rb") as f:
                        raw = f.read(8193)
                    if len(raw) > 8192:
                        continue
                    d = json.loads(raw)
                    if not isinstance(d, dict) or d.get("version") != 1:
                        continue
                    name, source = normalize_template(d.get("name"), d.get("source"))
                except (OSError, ValueError):
                    continue
                entries.append({"id": p.stem, "name": name, "source": source})
            return sorted(entries, key=lambda e: (e["name"].casefold(), e["id"]))

    def save(self, name, source):
        name, source = normalize_template(name, source)
        with self.lock:
            existing = self.list()
            if any(e["name"].casefold() == name.casefold() for e in existing):
                raise TemplateError("That name is already saved. Choose another name.")
            if len(self._files()) >= MAX_TEMPLATES:
                raise TemplateError("The 64-template limit is reached.")
            return self._write_template(name, source)

    def _write_template(self, name, source):
        self.directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        key = uuid.uuid4().hex
        fd, next_path = tempfile.mkstemp(prefix=".template-", dir=self.directory)
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                json.dump({"version": 1, "name": name, "source": source}, f, ensure_ascii=False)
                f.flush()
                os.fsync(f.fileno())
            os.replace(next_path, self.directory / (key + ".json"))
        finally:
            Path(next_path).unlink(missing_ok=True)
        return {"id": key, "name": name, "source": source}

    def import_reviewed(self, entries):
        """Append only validated board templates. Never overwrite a saved name."""
        if not isinstance(entries, list) or not 1 <= len(entries) <= MAX_TEMPLATES:
            raise TemplateError("Choose 1–64 reviewed templates.")
        normalized = []
        for entry in entries:
            if not isinstance(entry, dict) or set(entry) != {"name", "source"}:
                raise TemplateError("Invalid template entry.")
            normalized.append(normalize_template(entry["name"], entry["source"]))
        with self.lock:
            names = {e["name"].casefold(): template_steps_key(e["source"]) for e in self.list()}
            pending = []
            duplicates = conflicts = 0
            for name, source in normalized:
                key = name.casefold()
                steps_key = template_steps_key(source)
                if key in names:
                    if names[key] == steps_key:
                        duplicates += 1
                    else:
                        conflicts += 1
                    continue
                names[key] = steps_key
                pending.append((name, source))
            if len(self._files()) + len(pending) > MAX_TEMPLATES:
                raise TemplateError("Not enough room in the 64-template library. Nothing imported.")
            created = []
            try:
                for name, source in pending:
                    created.append(self._write_template(name, source))
            except OSError:
                for entry in created:
                    (self.directory / (entry["id"] + ".json")).unlink(missing_ok=True)
                raise
            return {"added": len(created), "duplicates": duplicates, "conflicts": conflicts}

    def remove(self, key):
        if not isinstance(key, str) or not KEY.fullmatch(key):
            raise TemplateError("Choose a saved template first.")
        with self.lock:
            try:
                (self.directory / (key + ".json")).unlink()
            except FileNotFoundError:
                raise TemplateError("That saved template no longer exists.") from None
