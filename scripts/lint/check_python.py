#!/usr/bin/env python3
"""Limits Ruff cannot express: file length, function length and repeated string literals."""

from __future__ import annotations

import ast
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

MAX_FILE_LINES = 300
MAX_FUNCTION_LINES = 60
MIN_STRING_LENGTH = 4
MAX_STRING_OCCURRENCES = 2
TEST_DIRECTORY = "tests"
FUNCTION_NODES = (ast.FunctionDef, ast.AsyncFunctionDef)
DOCUMENTED_NODES = (*FUNCTION_NODES, ast.Module, ast.ClassDef)


def source_files() -> list[Path]:
    command = ["git", "ls-files", "--cached", "--others", "--exclude-standard", "--", "*.py"]
    output = subprocess.run(command, capture_output=True, text=True, check=True).stdout
    return [path for name in output.splitlines() if (path := Path(name)).is_file()]


def is_test(path: Path) -> bool:
    return TEST_DIRECTORY in path.parts or path.name.startswith("test_")


def exempt_strings(tree: ast.Module) -> set[int]:
    """Ids of docstrings and dictionary keys, which are not magic values."""
    exempt: set[int] = set()
    for node in ast.walk(tree):
        if isinstance(node, DOCUMENTED_NODES) and ast.get_docstring(node) is not None:
            exempt.add(id(node.body[0].value))
        if isinstance(node, ast.Dict):
            exempt.update(id(key) for key in node.keys if key is not None)
    return exempt


def length_problems(path: Path, source: str, tree: ast.Module) -> list[str]:
    problems = []
    file_lines = len(source.splitlines())
    if file_lines > MAX_FILE_LINES:
        problems.append(f"{path}: file has {file_lines} lines (max {MAX_FILE_LINES})")
    for node in ast.walk(tree):
        if not isinstance(node, FUNCTION_NODES):
            continue
        lines = (node.end_lineno or node.lineno) - node.lineno + 1
        if lines > MAX_FUNCTION_LINES:
            problems.append(
                f"{path}:{node.lineno}: {node.name} has {lines} lines (max {MAX_FUNCTION_LINES})"
            )
    return problems


def main() -> int:
    problems: list[str] = []
    strings: defaultdict[str, list[str]] = defaultdict(list)
    for path in source_files():
        if is_test(path):
            continue
        source = path.read_text(encoding="utf-8")
        tree = ast.parse(source, filename=str(path))
        problems += length_problems(path, source, tree)
        exempt = exempt_strings(tree)
        for node in ast.walk(tree):
            if not isinstance(node, ast.Constant) or not isinstance(node.value, str):
                continue
            if len(node.value.strip()) >= MIN_STRING_LENGTH and id(node) not in exempt:
                strings[node.value].append(f"{path}:{node.lineno}")
    problems += [
        f"repeated string {value!r}: {' '.join(places)}"
        for value, places in strings.items()
        if len(places) > MAX_STRING_OCCURRENCES
    ]
    for problem in problems:
        print(problem, file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
