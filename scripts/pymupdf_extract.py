#!/usr/bin/env python3
"""
Extract PDF content for Compendium ingest using PyMuPDF (fitz).
Prefers per-page markdown when supported; otherwise plain text.
Usage: python pymupdf_extract.py <path-to.pdf>
"""
from __future__ import annotations

import sys


def main() -> None:
    if len(sys.argv) < 2:
        print("usage: pymupdf_extract.py <file.pdf>", file=sys.stderr)
        sys.exit(2)
    path = sys.argv[1]
    try:
        import fitz  # PyMuPDF
    except ImportError:
        print("PyMuPDF not installed: pip install pymupdf", file=sys.stderr)
        sys.exit(1)

    doc = fitz.open(path)
    parts: list[str] = []
    try:
        for page in doc:
            chunk: str | None = None
            try:
                md = page.get_text("markdown")
                if md and md.strip():
                    chunk = md.strip()
            except Exception:
                # PyMuPDF 1.27+ may assert or raise if "markdown" is not a supported get_text option.
                pass
            if not chunk:
                t = page.get_text()
                if t and t.strip():
                    chunk = t.strip()
            if chunk:
                parts.append(chunk)
    finally:
        doc.close()

    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    except AttributeError:
        pass
    sys.stdout.write("\n\n---\n\n".join(parts))


if __name__ == "__main__":
    main()
