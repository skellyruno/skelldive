"""SkellDive support facts, adapted from Freefall's metadata-only report.

No logs, machine identifiers, paths, prompts, display state or environment
values enter this report. Producing it does not send data anywhere.
"""
import http.client
import json
import re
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


# Draft 4 doctor: report what was actually checked; inventory is not inference.
_OLLAMA_PORT = 11434
_MAX_TAGS = 512 * 1024
_LOCAL_NAME = re.compile(r"[a-zA-Z0-9_.-][a-zA-Z0-9_.:/-]{0,95}")


def ollama_port():
    return _OLLAMA_PORT


def local_model_name(value):
    return isinstance(value, str) and bool(_LOCAL_NAME.fullmatch(value)) and 'cloud' not in value.lower()


def local_model_inventory():
    conn = http.client.HTTPConnection("127.0.0.1", _OLLAMA_PORT, timeout=2)
    try:
        conn.request("GET", "/api/tags")
        response = conn.getresponse()
        if response.status != 200:
            return {"status": "invalid", "models": []}
        payload = response.read(_MAX_TAGS + 1)
        if len(payload) > _MAX_TAGS:
            return {"status": "invalid", "models": []}
        doc = json.loads(payload)
        if not isinstance(doc, dict) or not isinstance(doc.get("models"), list):
            return {"status": "invalid", "models": []}
        models = []
        seen = set()
        for item in doc["models"]:
            if not isinstance(item, dict):
                continue
            name = item.get("name")
            if (not local_model_name(name) or item.get("remote_host")
                    or item.get("remote_model") or name in seen):
                continue
            models.append(name)
            seen.add(name)
            if len(models) == 100:
                break
        return {"status": "listed" if models else "empty", "models": models}
    except (ConnectionRefusedError, TimeoutError):
        return {"status": "unreachable", "models": []}
    except (OSError, http.client.HTTPException, ValueError, RecursionError):
        return {"status": "invalid", "models": []}
    finally:
        conn.close()
