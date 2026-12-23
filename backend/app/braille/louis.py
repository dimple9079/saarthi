"""Thin wrapper around the liblouis command-line translator (lou_translate).

liblouis is the open-source braille translator used by NVDA, Orca and JAWS-compatible tools.
We call the CLI (package `liblouis-bin`) so the backend has no Python-version-specific binding.
"""
import shutil
import subprocess
from functools import lru_cache

TABLES = {
    # Unified English Braille, uncontracted (grade 1) and contracted (grade 2).
    "ueb-g1": "unicode.dis,en-ueb-g1.ctb",
    "ueb-g2": "unicode.dis,en-ueb-g2.ctb",
    # Bharati Braille for Hindi (Devanagari), uncontracted.
    "hi": "unicode.dis,hi-in-g1.utb",
}


class BrailleUnavailable(RuntimeError):
    pass


def available() -> bool:
    return shutil.which("lou_translate") is not None


@lru_cache
def version() -> str:
    if not available():
        return "unavailable"
    out = subprocess.run(["lou_translate", "--version"], capture_output=True, text=True, timeout=10).stdout
    return out.splitlines()[0].strip() if out else "unknown"


def translate_lines(lines: list[str], table: str) -> list[str]:
    """Translate each line independently; returns Unicode braille strings (one per input line)."""
    if not lines:
        return []
    if not available():
        raise BrailleUnavailable("liblouis (lou_translate) is not installed on the server.")
    clean = [ln.replace("\n", " ").replace("\r", " ") for ln in lines]
    # Empty lines would be dropped by some liblouis versions; protect them.
    payload = "\n".join(ln if ln.strip() else "\u00a0" for ln in clean) + "\n"
    res = subprocess.run(
        ["lou_translate", "--forward", TABLES[table]], input=payload, capture_output=True, text=True, timeout=60
    )
    if res.returncode != 0:
        raise BrailleUnavailable(f"liblouis failed: {res.stderr.strip()[:200]}")
    out = res.stdout.split("\n")
    if out and out[-1] == "":
        out = out[:-1]
    if len(out) != len(clean):
        raise BrailleUnavailable("liblouis returned an unexpected number of lines.")
    return [o if c.strip() else "" for o, c in zip(out, clean)]


def has_escape(braille: str) -> bool:
    """liblouis writes characters it has no rule for as an escaped hex code using 8-dot cells."""
    return any(ord(ch) > 0x283F and 0x2800 <= ord(ch) <= 0x28FF for ch in braille)


@lru_cache(maxsize=4096)
def char_supported(ch: str, table: str) -> bool:
    return not has_escape(translate_lines([ch], table)[0])
