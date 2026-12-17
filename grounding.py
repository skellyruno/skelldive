"""Read a position from whatever a vision model answered and map it to the desktop."""

import json
import re
from typing import Any


NOT_FOUND = "The vision model does not see it on the screen."

_NUMBER = r"-?\d+(?:\.\d+)?"
_NUMBERS = rf"{_NUMBER}(?:\s*[,\s]\s*{_NUMBER}){{1,3}}"
_X_AND_Y = re.compile(
    rf"\bx[\"']?\s*[:=]\s*[\"']?({_NUMBER})[\"']?[\s,;]*(?:and\s+)?[\"']?\by[\"']?\s*[:=]\s*[\"']?({_NUMBER})",
    re.IGNORECASE,
)
_GROUP = re.compile(rf"[\[(>]\s*({_NUMBERS})\s*[\])<]")
_TAGGED = re.compile(rf"(?:<[^>]*>|[\[(\s])*({_NUMBERS})(?:<[^>]*>|[\])\s])*")
_REFUSAL = re.compile(
    r"\bnot[ _]?(?:found|visible|present)\b(?![\"']?\s*[:=]\s*false)|\bfound[\"']?\s*[:=]\s*false",
    re.IGNORECASE,
)
_Y_FIRST = "box_2d"  # Gemini and Gemma write [y1, x1, y2, x2]


def read_answer(text: str) -> list[float] | None:
    """Return [x, y] or [x1, y1, x2, y2] as written, [] for a refusal, None without a position."""
    text = text.rsplit("</think>", 1)[-1]
    start = text.find("{")
    while start >= 0:
        try:
            value, length = json.JSONDecoder().raw_decode(text[start:])
        except ValueError:
            length = 1
        else:
            found = _read(value)
            if found is not None:
                return found
        start = text.find("{", start + length)
    if pairs := _X_AND_Y.findall(text):
        return [float(value) for value in pairs[-1]]
    if groups := [group for group in _GROUP.findall(text) if group != "0, 1000"]:
        return _numbers(groups[-1])
    if match := _TAGGED.fullmatch(text):
        return _numbers(match[1])
    return [] if _REFUSAL.search(text) else None


def _numbers(text: str) -> list[float] | None:
    values = [float(value) for value in re.findall(_NUMBER, text)]
    return values if len(values) in {2, 4} else None


def _read(value: Any) -> list[float] | None:
    if isinstance(value, str):
        match = _TAGGED.fullmatch(value)
        return _numbers(match[1]) if match else None
    if isinstance(value, list):
        if len(value) in {2, 4} and all(_number(item) is not None for item in value):
            return [float(item) for item in value]
        return next((found for item in value if (found := _read(item)) is not None), None)
    if not isinstance(value, dict):
        return None
    if value.get("not_found") is True or value.get("found") is False:
        return []
    for names in (("x1", "y1", "x2", "y2"), ("x", "y")):
        corner = [_number(value.get(name)) for name in names]
        if None not in corner:
            return [number for number in corner if number is not None]
    for name, item in value.items():
        found = _read(item)
        if found is not None:
            if name == _Y_FIRST and len(found) == 4:
                return [found[1], found[0], found[3], found[2]]
            return found
    return None


def _number(value: Any) -> float | None:
    if isinstance(value, str) and re.fullmatch(_NUMBER, value.strip()):
        return float(value)
    if isinstance(value, bool) or not isinstance(value, int | float):
        return None
    return float(value)


