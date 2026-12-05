#!/usr/bin/env python3
"""Validate kanji test JSON files against project rules."""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ID_PATTERN = re.compile(r"^[a-zA-Z0-9_-]+$")
BRACKET_PATTERN = re.compile(r"【[^【】]+】")


def validate_test_data(data: dict) -> list[str]:
    errors: list[str] = []

    if not isinstance(data, dict):
        return ["Root JSON value must be an object."]

    for field in ("id", "title", "createdAt", "kanjiList", "readingQuestions", "writingQuestions"):
        if field not in data:
            errors.append(f"Missing required field: '{field}'")

    test_id = data.get("id")
    if isinstance(test_id, str):
        if not ID_PATTERN.match(test_id):
            errors.append(f"Invalid id '{test_id}': use only ASCII letters, digits, '-' and '_'.")
    elif "id" in data:
        errors.append("Field 'id' must be a string.")

    kanji_list = data.get("kanjiList")
    if not isinstance(kanji_list, list) or len(kanji_list) == 0:
        errors.append("Field 'kanjiList' must be a non-empty array of strings.")

    reading_questions = data.get("readingQuestions", [])
    if not isinstance(reading_questions, list):
        errors.append("Field 'readingQuestions' must be an array.")
    else:
        for idx, q in enumerate(reading_questions, start=1):
            if not isinstance(q, dict):
                errors.append(f"readingQuestions[{idx}] must be an object.")
                continue
            for req in ("kanji", "readingType", "sentence", "answer"):
                if not q.get(req):
                    errors.append(f"readingQuestions[{idx}] missing or empty '{req}'.")
            if q.get("readingType") not in ("音読み", "訓読み"):
                errors.append(
                    f"readingQuestions[{idx}].readingType must be '音読み' or '訓読み'."
                )
            sentence = q.get("sentence", "")
            if isinstance(sentence, str) and not BRACKET_PATTERN.search(sentence):
                errors.append(
                    f"readingQuestions[{idx}].sentence must wrap the target kanji in 【...】."
                )

    writing_questions = data.get("writingQuestions", [])
    if not isinstance(writing_questions, list):
        errors.append("Field 'writingQuestions' must be an array.")
    else:
        for idx, q in enumerate(writing_questions, start=1):
            if not isinstance(q, dict):
                errors.append(f"writingQuestions[{idx}] must be an object.")
                continue
            for req in ("kanji", "sentence", "answer"):
                if not q.get(req):
                    errors.append(f"writingQuestions[{idx}] missing or empty '{req}'.")
            box_count = q.get("boxCount")
            if not isinstance(box_count, int) or not (1 <= box_count <= 6):
                errors.append(
                    f"writingQuestions[{idx}].boxCount must be an integer between 1 and 6."
                )
            sentence = q.get("sentence", "")
            if isinstance(sentence, str) and not BRACKET_PATTERN.search(sentence):
                errors.append(
                    f"writingQuestions[{idx}].sentence must wrap the target reading in 【...】."
                )

    return errors


def main() -> int:
    if len(sys.argv) < 2:
        print("Usage: python3 scripts/validate_test.py <path/to/test.json> [...]")
        return 1

    has_error = False
    for raw_path in sys.argv[1:]:
        path = Path(raw_path)
        if not path.exists():
            print(f"[ERROR] File not found: {path}")
            has_error = True
            continue
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            print(f"[ERROR] Invalid JSON in {path}: {exc}")
            has_error = True
            continue

        errors = validate_test_data(data)
        if errors:
            has_error = True
            print(f"[FAIL] {path}")
            for err in errors:
                print(f"  - {err}")
        else:
            r_count = len(data.get("readingQuestions", []))
            w_count = len(data.get("writingQuestions", []))
            print(f"[OK] {path} (読み: {r_count}問, 書き取り: {w_count}問)")

    return 1 if has_error else 0


if __name__ == "__main__":
    raise SystemExit(main())
