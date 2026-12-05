#!/usr/bin/env python3
"""Local web server for the Kanji Test Editor & Print Preview app.

Zero external dependencies (Python 3.9+ standard library only).
Reads and writes kanji test JSON files in ./tests/.
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import re
import sys
import webbrowser
from datetime import date
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

BASE_DIR = Path(__file__).resolve().parent
PUBLIC_DIR = BASE_DIR / "public"
TESTS_DIR = BASE_DIR / "tests"
ID_PATTERN = re.compile(r"^[a-zA-Z0-9_-]+$")


def ensure_dirs() -> None:
    TESTS_DIR.mkdir(parents=True, exist_ok=True)


def sanitize_id(raw_id: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_-]+", "-", raw_id.strip()).strip("-")
    if not cleaned:
        cleaned = f"{date.today().isoformat()}-test"
    return cleaned


def list_tests() -> list[dict]:
    ensure_dirs()
    items = []
    for path in sorted(TESTS_DIR.glob("*.json"), reverse=True):
        try:
            data = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        test_id = data.get("id") or path.stem
        items.append(
            {
                "id": test_id,
                "filename": path.name,
                "title": data.get("title", test_id),
                "grade": data.get("grade", ""),
                "createdAt": data.get("createdAt", ""),
                "kanjiList": data.get("kanjiList", []),
                "readingCount": len(data.get("readingQuestions", [])),
                "writingCount": len(data.get("writingQuestions", [])),
            }
        )
    items.sort(key=lambda x: (x.get("createdAt", ""), x.get("id", "")), reverse=True)
    return items


def resolve_test_path(test_id: str) -> Path | None:
    if not ID_PATTERN.match(test_id):
        return None
    return TESTS_DIR / f"{test_id}.json"


class KanjiTestHandler(BaseHTTPRequestHandler):
    server_version = "KanjiTestServer/1.0"

    def log_message(self, format: str, *args) -> None:
        sys.stderr.write(f"[server] {self.address_string()} - {format % args}\n")

    def send_json(self, status: int, payload: object) -> None:
        body = json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self) -> dict | None:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            return None
        raw = self.rfile.read(length)
        try:
            return json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            return None

    def serve_static(self, req_path: str) -> None:
        rel = "index.html" if req_path in ("", "/") else req_path.lstrip("/")
        target = (PUBLIC_DIR / rel).resolve()
        if not str(target).startswith(str(PUBLIC_DIR.resolve())) or not target.is_file():
            self.send_error(404, "Not Found")
            return
        mime, _ = mimetypes.guess_type(str(target))
        content_type = mime or "application/octet-stream"
        if content_type.startswith("text/") or content_type in (
            "application/javascript",
            "application/json",
        ):
            content_type += "; charset=utf-8"
        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if path == "/api/tests":
            self.send_json(200, {"tests": list_tests()})
            return

        if path.startswith("/api/tests/"):
            test_id = path[len("/api/tests/") :].strip("/")
            file_path = resolve_test_path(test_id)
            if not file_path or not file_path.is_file():
                self.send_json(404, {"error": "Test not found"})
                return
            try:
                data = json.loads(file_path.read_text(encoding="utf-8"))
            except (OSError, json.JSONDecodeError) as exc:
                self.send_json(500, {"error": f"Failed to read test: {exc}"})
                return
            data["id"] = test_id
            self.send_json(200, data)
            return

        self.serve_static(path)

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if path != "/api/tests":
            self.send_json(404, {"error": "Endpoint not found"})
            return

        payload = self.read_json_body()
        if not isinstance(payload, dict):
            self.send_json(400, {"error": "Invalid JSON body"})
            return

        ensure_dirs()
        base_id = sanitize_id(str(payload.get("id") or f"{date.today().isoformat()}-test"))
        candidate = base_id
        suffix = 2
        while (TESTS_DIR / f"{candidate}.json").exists():
            candidate = f"{base_id}-{suffix}"
            suffix += 1

        payload["id"] = candidate
        payload.setdefault("createdAt", date.today().isoformat())
        payload.setdefault("title", "かんじテスト")
        payload.setdefault("grade", "")
        payload.setdefault("kanjiList", [])
        payload.setdefault("readingQuestions", [])
        payload.setdefault("writingQuestions", [])

        file_path = TESTS_DIR / f"{candidate}.json"
        file_path.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        self.send_json(201, payload)

    def do_PUT(self) -> None:
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if not path.startswith("/api/tests/"):
            self.send_json(404, {"error": "Endpoint not found"})
            return

        test_id = path[len("/api/tests/") :].strip("/")
        file_path = resolve_test_path(test_id)
        if not file_path:
            self.send_json(400, {"error": "Invalid test ID"})
            return

        payload = self.read_json_body()
        if not isinstance(payload, dict):
            self.send_json(400, {"error": "Invalid JSON body"})
            return

        ensure_dirs()
        payload["id"] = test_id
        file_path.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
        )
        self.send_json(200, payload)

    def do_DELETE(self) -> None:
        parsed = urlparse(self.path)
        path = unquote(parsed.path)

        if not path.startswith("/api/tests/"):
            self.send_json(404, {"error": "Endpoint not found"})
            return

        test_id = path[len("/api/tests/") :].strip("/")
        file_path = resolve_test_path(test_id)
        if not file_path or not file_path.is_file():
            self.send_json(404, {"error": "Test not found"})
            return

        file_path.unlink()
        self.send_json(200, {"deleted": test_id})


def main() -> None:
    parser = argparse.ArgumentParser(description="Kanji Test Editor & Print Preview Server")
    parser.add_argument("--host", default="127.0.0.1", help="Host to bind (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8000, help="Port to listen on (default: 8000)")
    parser.add_argument(
        "--no-open", action="store_true", help="Do not automatically open the browser"
    )
    args = parser.parse_args()

    ensure_dirs()
    server = ThreadingHTTPServer((args.host, args.port), KanjiTestHandler)
    url = f"http://{args.host}:{args.port}"
    print(f"Kanji Test App running at {url}")
    print(f"Tests directory: {TESTS_DIR}")
    print("Press Ctrl+C to stop.")

    if not args.no_open:
        try:
            webbrowser.open(url)
        except Exception:
            pass

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
