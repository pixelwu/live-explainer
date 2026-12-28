#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.11"
# dependencies = [
#   "edge-tts>=7.3.1",
# ]
# ///
"""
Live Explainer Bundler
----------------------
Compiles a lightweight *.lesson.json into a self-contained single-file HTML
explainer (~1 MB) with:
  - Concurrent beat-level TTS synthesis (edge-tts default, pluggable providers)
  - SHA-256 disk cache (~/.cache/live-explainer/tts/) for sub-second rebuilds
  - Seamless single continuous MP3 track with natural breath pauses (ffmpeg)
  - Exact millisecond alignment per beat & per chapter for zero-drift scrubbing
"""

from __future__ import annotations

import argparse
import asyncio
import base64
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Protocol

import edge_tts

SKILL_DIR = Path(__file__).resolve().parent.parent
FRAMEWORK_DIR = SKILL_DIR / "framework"
CACHE_DIR = Path.home() / ".cache" / "live-explainer" / "tts"

DEFAULT_VOICE = "zh-CN-XiaoxiaoNeural"
DEFAULT_RATE = "+8%"
BEAT_GAP_SEC = 0.0  # edge-tts naturally includes ~0.6s breath across consecutive beats
CHAPTER_GAP_SEC = 0.35


# ---------------------------------------------------------------------------
# Pluggable TTS Provider Abstraction
# ---------------------------------------------------------------------------
class TTSProvider(Protocol):
    name: str

    async def synthesize(self, text: str, out_path: Path, voice: str, rate: str) -> None: ...


class EdgeTTSProvider:
    name = "edge-tts"

    async def synthesize(self, text: str, out_path: Path, voice: str, rate: str) -> None:
        comm = edge_tts.Communicate(text=text, voice=voice, rate=rate)
        await comm.save(str(out_path))


PROVIDERS: dict[str, TTSProvider] = {
    "edge-tts": EdgeTTSProvider(),
}


def cache_path_for(provider: str, voice: str, rate: str, text: str) -> Path:
    key = hashlib.sha256(f"{provider}|{voice}|{rate}|{text}".encode("utf-8")).hexdigest()[:24]
    return CACHE_DIR / f"{key}.mp3"


def probe_duration_ms(media_path: Path) -> int:
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        str(media_path),
    ]
    out = subprocess.check_output(cmd, text=True).strip()
    return max(100, int(round(float(out) * 1000)))


def ensure_silence_mp3(duration_sec: float, target: Path) -> int:
    if not target.exists():
        target.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-f",
                "lavfi",
                "-i",
                "anullsrc=r=24000:cl=mono",
                "-t",
                f"{duration_sec:.3f}",
                "-c:a",
                "libmp3lame",
                "-b:a",
                "48k",
                str(target),
            ],
            check=True,
        )
    return probe_duration_ms(target)


async def synthesize_all_beats(
    lesson: dict,
    provider_name: str,
    voice: str,
    rate: str,
    concurrency: int = 8,
) -> list[tuple[int, int, Path]]:
    provider = PROVIDERS.get(provider_name)
    if not provider:
        raise ValueError(f"Unsupported TTS provider: {provider_name}")

    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(concurrency)
    jobs: list[tuple[int, int, str, Path]] = []

    for ch_idx, ch in enumerate(lesson.get("chapters", [])):
        for b_idx, beat in enumerate(ch.get("beats", [])):
            text = (beat.get("say") or "").strip()
            if not text:
                raise ValueError(f"Empty 'say' in chapter {ch_idx + 1}, beat {b_idx + 1}")
            cpath = cache_path_for(provider_name, voice, rate, text)
            jobs.append((ch_idx, b_idx, text, cpath))

    hits = 0
    misses = 0

    async def run_one(ch_idx: int, b_idx: int, text: str, cpath: Path) -> tuple[int, int, Path]:
        nonlocal hits, misses
        if cpath.exists() and cpath.stat().st_size > 200:
            hits += 1
            return (ch_idx, b_idx, cpath)
        misses += 1
        tmp = cpath.with_suffix(".tmp.mp3")
        async with sem:
            await provider.synthesize(text, tmp, voice=voice, rate=rate)
        tmp.replace(cpath)
        return (ch_idx, b_idx, cpath)

    results = await asyncio.gather(*(run_one(*j) for j in jobs))
    print(f"[TTS] {provider_name} ({voice}, {rate}): {misses} synthesized, {hits} cached", file=sys.stderr)
    return list(results)


def build_audio_and_timings(
    lesson: dict,
    beat_files: list[tuple[int, int, Path]],
) -> tuple[bytes, dict]:
    if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
        raise RuntimeError("ffmpeg and ffprobe are required for audio merging and exact timing.")

    beat_gap_path = CACHE_DIR / f"_silence_{int(BEAT_GAP_SEC * 1000)}ms.mp3"
    chapter_gap_path = CACHE_DIR / f"_silence_{int(CHAPTER_GAP_SEC * 1000)}ms.mp3"
    beat_gap_ms = ensure_silence_mp3(BEAT_GAP_SEC, beat_gap_path) if BEAT_GAP_SEC > 0 else 0
    chapter_gap_ms = ensure_silence_mp3(CHAPTER_GAP_SEC, chapter_gap_path) if CHAPTER_GAP_SEC > 0 else 0

    file_map = {(c, b): p for c, b, p in beat_files}
    concat_entries: list[Path] = []
    cursor_ms = 0

    chapters = lesson.get("chapters", [])
    for ch_idx, ch in enumerate(chapters):
        ch_start = cursor_ms
        beats = ch.get("beats", [])
        for b_idx, beat in enumerate(beats):
            mp3_path = file_map[(ch_idx, b_idx)]
            dur_ms = probe_duration_ms(mp3_path)
            beat["startMs"] = cursor_ms
            beat["endMs"] = cursor_ms + dur_ms
            concat_entries.append(mp3_path)
            cursor_ms += dur_ms

            is_last_beat_in_ch = b_idx == len(beats) - 1
            is_last_ch = ch_idx == len(chapters) - 1
            if not is_last_beat_in_ch and beat_gap_ms > 0:
                concat_entries.append(beat_gap_path)
                cursor_ms += beat_gap_ms
            elif is_last_beat_in_ch and not is_last_ch and chapter_gap_ms > 0:
                concat_entries.append(chapter_gap_path)
                cursor_ms += chapter_gap_ms

        ch["startMs"] = ch_start
        ch["endMs"] = cursor_ms

    lesson["totalMs"] = cursor_ms

    with tempfile.TemporaryDirectory() as td:
        td_path = Path(td)
        list_file = td_path / "concat.txt"
        merged_mp3 = td_path / "merged.mp3"
        lines = [f"file '{p.resolve().as_posix()}'" for p in concat_entries]
        list_file.write_text("\n".join(lines), encoding="utf-8")
        # Clean monotonic CBR MP3 re-encode eliminates DTS discontinuity warnings & seek drift
        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-v",
                "error",
                "-f",
                "concat",
                "-safe",
                "0",
                "-i",
                str(list_file),
                "-c:a",
                "libmp3lame",
                "-b:a",
                "48k",
                "-ar",
                "24000",
                "-ac",
                "1",
                str(merged_mp3),
            ],
            check=True,
        )
        merged_ms = probe_duration_ms(merged_mp3)
        if merged_ms > 0 and abs(merged_ms - cursor_ms) > 50:
            # Proportionally normalize timestamps to actual merged stream duration (<0.2% correction)
            scale = merged_ms / cursor_ms
            for ch in chapters:
                ch["startMs"] = int(round(ch["startMs"] * scale))
                ch["endMs"] = int(round(ch["endMs"] * scale))
                for beat in ch.get("beats", []):
                    beat["startMs"] = int(round(beat["startMs"] * scale))
                    beat["endMs"] = int(round(beat["endMs"] * scale))
            lesson["totalMs"] = merged_ms
        audio_bytes = merged_mp3.read_bytes()

    return audio_bytes, lesson


def build_silent_timings(lesson: dict) -> dict:
    """Instant dry-run timing estimate (~220ms/char) for --no-audio visual iteration."""
    cursor_ms = 0
    chapters = lesson.get("chapters", [])
    for ch_idx, ch in enumerate(chapters):
        ch_start = cursor_ms
        beats = ch.get("beats", [])
        for b_idx, beat in enumerate(beats):
            text = (beat.get("say") or "").strip()
            dur_ms = max(1800, int(len(text) * 210))
            beat["startMs"] = cursor_ms
            beat["endMs"] = cursor_ms + dur_ms
            cursor_ms += dur_ms
            if b_idx < len(beats) - 1:
                cursor_ms += int(BEAT_GAP_SEC * 1000)
            elif ch_idx < len(chapters) - 1:
                cursor_ms += int(CHAPTER_GAP_SEC * 1000)
        ch["startMs"] = ch_start
        ch["endMs"] = cursor_ms
    lesson["totalMs"] = cursor_ms
    return lesson


def bundle_html(lesson: dict, audio_bytes: bytes | None) -> str:
    shell = (FRAMEWORK_DIR / "shell.html").read_text(encoding="utf-8")
    tokens_css = (FRAMEWORK_DIR / "tokens.css").read_text(encoding="utf-8")
    motion_css = (FRAMEWORK_DIR / "motion.css").read_text(encoding="utf-8")
    player_css = (FRAMEWORK_DIR / "player.css").read_text(encoding="utf-8")
    stage_kit_js = (FRAMEWORK_DIR / "stage-kit.js").read_text(encoding="utf-8")
    player_js = (FRAMEWORK_DIR / "player.js").read_text(encoding="utf-8")

    # Escape closing script tags inside JSON safely
    lesson_json = json.dumps(lesson, ensure_ascii=False).replace("</", "<\\/")
    audio_b64 = base64.b64encode(audio_bytes).decode("ascii") if audio_bytes else ""
    safe_title = (lesson.get("title") or "动态讲解").replace("<", "&lt;").replace(">", "&gt;")

    html = shell
    html = html.replace("{{TITLE}}", safe_title)
    html = html.replace("{{TOKENS_CSS}}", tokens_css)
    html = html.replace("{{MOTION_CSS}}", motion_css)
    html = html.replace("{{PLAYER_CSS}}", player_css)
    html = html.replace("{{STAGE_KIT_JS}}", stage_kit_js)
    html = html.replace("{{PLAYER_JS}}", player_js)
    html = html.replace("{{LESSON_JSON}}", lesson_json)
    html = html.replace("{{AUDIO_BASE64}}", audio_b64)
    return html


def main() -> None:
    parser = argparse.ArgumentParser(description="Bundle a live-explainer lesson JSON into a single HTML file.")
    parser.add_argument("lesson", type=Path, help="Path to *.lesson.json")
    parser.add_argument("-o", "--output", type=Path, default=None, help="Output HTML path")
    parser.add_argument("--provider", default=None, help="TTS provider (default: edge-tts)")
    parser.add_argument("--voice", default=None, help="TTS voice ID (default: zh-CN-XiaoxiaoNeural)")
    parser.add_argument("--rate", default=None, help="TTS rate (default: +8%)")
    parser.add_argument("--no-audio", action="store_true", help="Skip TTS and build silent preview immediately")
    parser.add_argument("--open", action="store_true", help="Open output HTML in default browser after build")
    args = parser.parse_args()

    lesson_path = args.lesson.resolve()
    lesson = json.loads(lesson_path.read_text(encoding="utf-8"))

    out_path = args.output
    if out_path is None:
        stem = lesson_path.name.removesuffix(".lesson.json").removesuffix(".json")
        out_path = lesson_path.with_name(f"{stem}.html")
    else:
        out_path = out_path.resolve()
    out_path.parent.mkdir(parents=True, exist_ok=True)

    voice_cfg = lesson.get("voice") or {}
    provider_name = args.provider or voice_cfg.get("provider") or "edge-tts"
    voice_name = args.voice or voice_cfg.get("name") or DEFAULT_VOICE
    rate = args.rate or voice_cfg.get("rate") or DEFAULT_RATE

    audio_bytes: bytes | None = None
    if args.no_audio:
        lesson = build_silent_timings(lesson)
    else:
        beat_files = asyncio.run(synthesize_all_beats(lesson, provider_name, voice_name, rate))
        audio_bytes, lesson = build_audio_and_timings(lesson, beat_files)

    html = bundle_html(lesson, audio_bytes)
    out_path.write_text(html, encoding="utf-8")

    size_kb = out_path.stat().st_size / 1024
    dur_s = lesson.get("totalMs", 0) / 1000
    print(f"[OK] Built {out_path} ({size_kb:.1f} KB, {dur_s:.1f}s)", file=sys.stderr)

    if args.open:
        subprocess.run(["open", str(out_path)], check=False)


if __name__ == "__main__":
    main()
