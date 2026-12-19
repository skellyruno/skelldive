import re
_COORDINATES = re.compile(
    r"[\s,]*(?:\b(?:located\s+)?(?:at|near|around)\s+)?(?:\b(?:coordinates?|position|point|pixels?)\s*:?\s*)?"
    r"(?:[(\[]\s*(?:x\s*[=:]\s*)?\d+(?:\.\d+)?\s*,\s*(?:y\s*[=:]\s*)?\d+(?:\.\d+)?"
    r"(?:\s*,\s*\d+(?:\.\d+)?){0,2}\s*[)\]]"
    r"|\bx\s*[=:]\s*\d+(?:\.\d+)?\s*,?\s*y\s*[=:]\s*\d+(?:\.\d+)?)",
    re.IGNORECASE,
)
def clean_target(target: str) -> str:
    """Drop coordinates that a language model guessed, they send the eyes to the wrong place."""
    return " ".join(_COORDINATES.sub("", target).split()).strip(" ,") or target

