"""SkellDive support facts, adapted from Freefall's metadata-only report.

No logs, machine identifiers, paths, prompts, display state or environment
values enter this report. Producing it does not send data anywhere.
"""
import sys


def report():
    """Build a new fixed-schema support snapshot using safe runtime facts."""
    return {
        "schema": 1,
        "product": "SkellDive",
        "python": ".".join(map(str, sys.version_info[:3])),
        "platform_family": {
            "win32": "Windows",
            "darwin": "macOS",
            "linux": "Linux",
        }.get(sys.platform, "Other"),
        "capabilities": {
            "practice": "simulated",
            "studio_file_checks": "local",
            "desktop_review": "available" if sys.platform == "win32" else "Windows only",
            "generation": "optional local model",
        },
    }
