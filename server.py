#!/usr/bin/env python3
"""落键 · Piano practice player.

Searches the open HamieNET MIDI archive and serves the MIDI bytes to a
falling-notes browser player. Stdlib only: no framework, no build step.
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
STATIC_DIR = BASE_DIR / "static"
UPSTREAM = "https://www.hamienet.com"
MAX_MIDI_BYTES = 6 * 1024 * 1024
SEARCH_TTL = 600
USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)
HEADERS = {
    "User-Agent": USER_AGENT,
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    "Referer": UPSTREAM + "/",
}
STOP_WORDS = {
    "a", "an", "the", "of", "in", "on", "for", "to", "and", "or",
    "my", "me", "mr", "mrs", "ms", "dr", "feat", "ft",
}

_search_cache: dict[str, tuple[float, dict]] = {}
_search_lock = threading.Lock()
_midi_lock = threading.Lock()


class UpstreamError(RuntimeError):
    pass


def _fetch(url: str, timeout: float = 20, max_bytes: int | None = None) -> bytes:
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = resp.read(max_bytes + 1 if max_bytes is not None else -1)
        if max_bytes is not None and len(data) > max_bytes:
            raise ValueError("response too large")
        return data


def parse_json(data: bytes):
    text = data.decode("utf-8", "replace").lstrip("\ufeff \t\r\n")
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        parsed, _ = json.JSONDecoder().raw_decode(text)
        return parsed


def normalize_text(value: str) -> str:
    value = (value or "").lower().replace("_", " ")
    value = re.sub(r"[^\w\u4e00-\u9fff]+", " ", value)
    return re.sub(r"\s+", " ", value).strip()


def clean_title(title: str) -> str:
    title = (title or "").strip()
    title = re.sub(r"^\s*0\d{1,4}\s*[._-]?\s*", "", title)
    title = re.sub(r"^\s*\d{1,4}\s*[._-]\s*", "", title)
    title = re.sub(r"\.(mid|midi)\s*$", "", title, flags=re.I)
    title = title.replace("_", " ")
    title = re.sub(r"\s+", " ", title).strip()
    return title or "未命名曲目"


def clean_artist(artist: str | None) -> str:
    artist = (artist or "").strip()
    if artist.lower() in {"m", "unknown", "unknown artist", "-", "n/a"}:
        return ""
    return artist[:80]


def is_piano(track: dict) -> bool:
    for instrument in track.get("instruments") or []:
        if not isinstance(instrument, dict):
            continue
        try:
            program = int(instrument.get("program"))
        except (TypeError, ValueError):
            program = -1
        name = (instrument.get("name") or "").lower()
        if 0 <= program <= 7 or "piano" in name:
            return True
    return False


def result_queries(query: str) -> list[str]:
    tokens = [t for t in normalize_text(query).split() if t not in STOP_WORDS]
    extras = sorted({t for t in tokens if len(t) >= 4}, key=len, reverse=True)[:2]
    return list(dict.fromkeys([query.strip()] + extras))


def _fetch_search(query: str) -> list[dict]:
    params = urllib.parse.urlencode({"q": query, "limit": 50})
    data = _fetch(f"{UPSTREAM}/api/tracks?{params}", timeout=15, max_bytes=4 * 1024 * 1024)
    parsed = parse_json(data)
    if not isinstance(parsed, list):
        raise UpstreamError("曲库返回了意外的数据")
    return [x for x in parsed if isinstance(x, dict)]


def rank_results(query: str, tracks: list[dict]) -> list[tuple[float, dict]]:
    tokens = [t for t in normalize_text(query).split() if t not in STOP_WORDS]
    phrase = " ".join(tokens)
    ranked: list[tuple[float, dict]] = []

    for track in tracks:
        title = track.get("title") or ""
        artist = track.get("artist") or ""
        title_norm = normalize_text(title)
        haystack = normalize_text(f"{title} {artist}")
        if not haystack:
            continue

        score = 0.0
        if phrase and phrase in title_norm:
            score += 120
        elif phrase and phrase in haystack:
            score += 80

        if tokens:
            covered = sum(1 for token in tokens if token in haystack)
            if covered == 0 and any("\u4e00" <= char <= "\u9fff" for char in query):
                continue
            score += 80 * covered / len(tokens)
            if covered == len(tokens):
                score += 30

        piano = is_piano(track)
        if piano:
            score += 35
        if "piano" in title_norm:
            score += 15

        try:
            duration = int(track.get("durationSec") or 0)
        except (TypeError, ValueError):
            duration = 0
        if 90 <= duration <= 600:
            score += 10
        elif duration < 30:
            score -= 20
        elif duration > 900:
            score -= 8

        notes = track.get("noteCount")
        try:
            notes = int(notes) if notes is not None else 0
        except (TypeError, ValueError):
            notes = 0
        score += 3 if notes > 0 else -3

        score -= len(title) * 0.02
        ranked.append((score, track))

    def note_count(track: dict) -> int:
        try:
            return int(track.get("noteCount") or 0)
        except (TypeError, ValueError):
            return 0

    ranked.sort(
        key=lambda item: (
            -item[0],
            -int(is_piano(item[1])),
            -note_count(item[1]),
            len(item[1].get("title") or ""),
        )
    )
    return ranked


def shape_result(track: dict) -> dict:
    track_id = str(track.get("id") or "")
    try:
        duration_sec = int(track.get("durationSec") or 0)
    except (TypeError, ValueError):
        duration_sec = 0
    return {
        "id": track_id,
        "title": clean_title(track.get("title") or ""),
        "artist": clean_artist(track.get("artist")),
        "duration": track.get("duration") or "",
        "durationSec": duration_sec,
        "difficulty": track.get("difficulty") or "",
        "noteCount": track.get("noteCount"),
        "piano": is_piano(track),
        "url": f"{UPSTREAM}/track/{track_id}",
    }


def search(query: str) -> dict:
    query = (query or "").strip()[:100]
    if not query:
        return {"query": query, "results": []}

    cache_key = normalize_text(query)
    now = time.time()
    with _search_lock:
        cached = _search_cache.get(cache_key)
        if cached and cached[0] > now:
            return cached[1]
        if cached:
            _search_cache.pop(cache_key, None)

    queries = result_queries(query)
    merged: dict[str, dict] = {}
    errors: list[Exception] = []
    with ThreadPoolExecutor(max_workers=min(3, len(queries))) as pool:
        futures = {pool.submit(_fetch_search, q): q for q in queries}
        for future in as_completed(futures):
            try:
                for track in future.result():
                    track_id = str(track.get("id") or "")
                    if track_id:
                        merged[track_id] = track
            except Exception as exc:
                errors.append(exc)

    if not merged and errors:
        raise UpstreamError("曲库暂时连不上，请稍后再试")

    ranked = rank_results(query, list(merged.values()))
    payload = {"query": query, "results": [shape_result(t) for _, t in ranked[:30]]}

    with _search_lock:
        if len(_search_cache) >= 200:
            _search_cache.pop(next(iter(_search_cache)), None)
        _search_cache[cache_key] = (now + SEARCH_TTL, payload)
    return payload


def fetch_midi(track_id: str, cache_dir: Path) -> bytes:
    cache_dir.mkdir(parents=True, exist_ok=True)
    cache_path = cache_dir / f"{track_id}.mid"
    if cache_path.is_file() and cache_path.stat().st_size > 0:
        return cache_path.read_bytes()

    with _midi_lock:
        if cache_path.is_file() and cache_path.stat().st_size > 0:
            return cache_path.read_bytes()

        detail = parse_json(_fetch(f"{UPSTREAM}/api/tracks/{track_id}", timeout=15))
        if not isinstance(detail, dict):
            raise UpstreamError("曲目信息无效")

        rel = detail.get("cleanMidiPath") or detail.get("midiPath")
        if not isinstance(rel, str) or not rel.startswith("/storage/"):
            raise UpstreamError("这个条目没有可下载的 MIDI")

        data: bytes | None = None
        for candidate in (detail.get("cleanMidiPath"), detail.get("midiPath")):
            if not isinstance(candidate, str) or not candidate.startswith("/storage/"):
                continue
            try:
                data = _fetch(UPSTREAM + candidate, timeout=30, max_bytes=MAX_MIDI_BYTES)
                if data.startswith(b"MThd"):
                    break
            except Exception:
                data = None
        if not data or not data.startswith(b"MThd"):
            raise UpstreamError("下载到的文件不是有效的 MIDI")

        tmp_path = cache_path.with_suffix(".mid.tmp")
        tmp_path.write_bytes(data)
        os.replace(tmp_path, cache_path)
        return data


class Handler(BaseHTTPRequestHandler):
    server_version = "PianoPlayer/1.0"
    cache_dir: Path = BASE_DIR / "cache"

    def _send_json(self, payload: dict, status: int = 200) -> None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self._send_bytes(data, "application/json; charset=utf-8", status=status)

    def _send_bytes(
        self,
        data: bytes,
        content_type: str,
        status: int = 200,
        headers: dict[str, str] | None = None,
    ) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("X-Content-Type-Options", "nosniff")
        for key, value in (headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def do_HEAD(self) -> None:
        self.do_GET()

    def do_GET(self) -> None:
        parsed = urllib.parse.urlsplit(self.path)
        path = parsed.path
        query = urllib.parse.parse_qs(parsed.query)
        try:
            if path == "/api/health":
                self._send_json({"ok": True})
                return

            if path == "/api/search":
                term = (query.get("q") or [""])[0]
                payload = search(term)
                self._send_json(payload)
                return

            midi_match = re.fullmatch(r"/api/midi/(\d{1,20})", path)
            if midi_match:
                track_id = midi_match.group(1)
                data = fetch_midi(track_id, self.cache_dir)
                headers = {"Cache-Control": "public, max-age=3600"}
                if (query.get("download") or [""])[0]:
                    headers["Content-Disposition"] = f'attachment; filename="piano-{track_id}.mid"'
                    headers["Cache-Control"] = "no-store"
                self._send_bytes(data, "audio/midi", headers=headers)
                return

            self._serve_static(path)
        except UpstreamError as exc:
            self._send_json({"error": str(exc)}, status=502)
        except Exception as exc:
            self._send_json({"error": f"服务器出错了：{exc}"}, status=500)

    def _serve_static(self, path: str) -> None:
        if path in {"", "/"}:
            path = "/index.html"
        rel = urllib.parse.unquote(path).lstrip("/")
        if not rel or ".." in rel.split("/") or rel.startswith("."):
            self._send_json({"error": "页面不存在"}, status=404)
            return

        target = (STATIC_DIR / rel).resolve()
        static_root = STATIC_DIR.resolve()
        if static_root not in target.parents or not target.is_file():
            self._send_json({"error": "页面不存在"}, status=404)
            return

        content_type = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        if target.suffix == ".mid":
            content_type = "audio/midi"
        cache_control = "no-cache"
        if rel.startswith(("vendor/", "samples/")):
            cache_control = "public, max-age=2592000, immutable"
        elif target.name not in {"index.html", "app.js", "style.css"}:
            cache_control = "public, max-age=3600"
        self._send_bytes(
            target.read_bytes(),
            content_type,
            headers={"Cache-Control": cache_control},
        )

    def log_message(self, fmt: str, *args) -> None:
        sys.stderr.write("%s %s\n" % (self.log_date_time_string(), fmt % args))


def selftest() -> None:
    assert clean_title("0086 merry christmas mr lawrence piano") == "merry christmas mr lawrence piano"
    assert clean_title("0410 Fur Elise") == "Fur Elise"
    assert clean_title("1812 Overture") == "1812 Overture"
    assert clean_title("Foo.MID") == "Foo"
    assert clean_artist("M") == ""
    assert clean_artist("Kotaro Oshio") == "Kotaro Oshio"
    assert result_queries("merry christmas mr lawrence") == [
        "merry christmas mr lawrence", "christmas", "lawrence"
    ]
    piano = {
        "id": "p", "title": "0086 merry christmas mr lawrence piano", "artist": "M",
        "durationSec": 288, "noteCount": 2871,
        "instruments": [{"name": "Acoustic Grand Piano", "program": 0}],
    }
    guitar = {
        "id": "g", "title": "Merry Christmas Mr. Lawrence", "artist": "Kotaro Oshio",
        "durationSec": 457, "noteCount": 2786,
        "instruments": [{"name": "Acoustic Guitar (steel)", "program": 25}],
    }
    generic = {
        "id": "x", "title": "Merry Christmas Everybody", "artist": "Slade",
        "durationSec": 221, "noteCount": 7099,
        "instruments": [{"name": "Acoustic Grand Piano", "program": 0}],
    }
    ranked = rank_results("merry christmas mr lawrence", [generic, guitar, piano])
    assert ranked[0][1]["id"] == "p", ranked
    assert ranked[1][1]["id"] == "g", ranked
    assert shape_result(piano)["piano"] is True
    assert shape_result(guitar)["piano"] is False
    print("selftest ok")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=18086)
    parser.add_argument("--cache-dir", default=str(BASE_DIR / "cache"))
    parser.add_argument("--selftest", action="store_true")
    args = parser.parse_args()

    if args.selftest:
        selftest()
        return

    Handler.cache_dir = Path(args.cache_dir)
    Handler.cache_dir.mkdir(parents=True, exist_ok=True)
    mimetypes.add_type("audio/midi", ".mid")
    mimetypes.add_type("audio/mpeg", ".mp3")
    server = ThreadingHTTPServer((args.host, args.port), Handler)
    server.daemon_threads = True
    print(f"piano-player listening on http://{args.host}:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
