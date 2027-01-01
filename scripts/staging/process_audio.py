#!/usr/bin/env python3
"""Turn raw Freesound downloads into small, level-matched candidates for review.

1. Log in to Freesound and download the originals listed in docs/audio_sourcing_sprint22.md into
   assets/staging/audio/raw/. Keep Freesound's file names: files are matched by their leading ID.
2. Run:  python3 scripts/staging/process_audio.py            (needs ffmpeg and numpy)
3. Listen to assets/staging/audio/ready/ and read its report.json before copying anything to game/public/.

Cue settings (trim points, filters, number of footsteps) live in audio_sources.json.

Loops: the seam is crossfaded, then the file is padded with PAD_S of wrapped audio at each end, so the
silence MP3 encoders add never lands inside the loop. Play them with
    source.loop = true; source.loopStart = PAD_S; source.loopEnd = PAD_S + loop_seconds;
using loop_seconds from report.json.
"""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
STAGING = HERE.parents[1] / "assets" / "staging" / "audio"
SR = 48000
PAD_S = 0.1
CROSSFADE_S = 2.0
LOOP_LUFS = -23.0
PEAK_DB = {"loop": -3.0, "oneshot": -3.0, "steps": -6.0}
BITRATE = {1: "64k", 2: "96k"}


def db(x: float) -> float:
    return 10 ** (x / 20)


def decode(path: Path, cue: dict) -> np.ndarray:
    filters = []
    if cue.get("highpass"):
        filters.append(f"highpass=f={cue['highpass']}")
    if cue.get("lowpass"):
        filters += [f"lowpass=f={cue['lowpass']}"] * 2
    # Filter before trimming so filter start-up is not audible in the cut
    cmd = ["ffmpeg", "-v", "error", "-i", str(path)]
    if filters:
        cmd += ["-af", ",".join(filters)]
    cmd += ["-ac", str(cue["channels"]), "-ar", str(SR), "-f", "f32le", "-"]
    raw = subprocess.run(cmd, check=True, capture_output=True).stdout
    audio = np.frombuffer(raw, dtype=np.float32).reshape(-1, cue["channels"]).astype(np.float64)
    a = int(cue.get("start", 0) * SR)
    b = a + int(cue["length"] * SR)
    if kind_needs_full(cue) and len(audio) < b:
        raise ValueError(f"source is {len(audio) / SR:.1f}s, cue needs {b / SR:.1f}s")
    return audio[a:b]


def kind_needs_full(cue: dict) -> bool:
    return cue["kind"] == "loop"


def make_loop(x: np.ndarray) -> np.ndarray:
    """Equal-power crossfade of the tail into the head, so the end runs straight into the start."""
    n = min(int(CROSSFADE_S * SR), len(x) // 4)
    t = np.linspace(0, np.pi / 2, n)[:, None]
    head = x[:n] * np.sin(t) + x[-n:] * np.cos(t)
    return np.concatenate([head, x[n:-n]])


def fade(x: np.ndarray, in_s: float, out_s: float) -> np.ndarray:
    x = x.copy()
    a, b = min(int(in_s * SR), len(x) // 2), min(int(out_s * SR), len(x) // 2)
    x[:a] *= np.linspace(0, 1, a)[:, None]
    x[-b:] *= np.linspace(1, 0, b)[:, None]
    return x


def loudness(x: np.ndarray) -> float:
    cmd = ["ffmpeg", "-hide_banner", "-nostats", "-f", "f32le", "-ar", str(SR), "-ac", str(x.shape[1]),
           "-i", "-", "-af", "ebur128", "-f", "null", "-"]
    log = subprocess.run(cmd, input=x.astype(np.float32).tobytes(), check=True, capture_output=True).stderr.decode()
    return float(re.findall(r"I:\s+(-?[\d.]+|-inf) LUFS", log)[-1])


def set_level(x: np.ndarray, kind: str) -> np.ndarray:
    peak = np.abs(x).max()
    if peak < 1e-5:
        raise ValueError("segment is silent: adjust start/length")
    gain = db(PEAK_DB[kind]) / peak
    if kind == "loop":  # match loudness, but never push peaks past the ceiling
        gain = min(gain, db(LOOP_LUFS - loudness(x)))
    return x * gain


def find_steps(x: np.ndarray, takes: int) -> list[np.ndarray]:
    """Cut individual footsteps at loudness onsets, at least 0.3 s apart."""
    hop = SR // 200
    mono = np.abs(x).max(axis=1)
    env = mono[: len(mono) // hop * hop].reshape(-1, hop).max(axis=1)
    threshold = np.percentile(env, 99) * 0.35
    onsets, i = [], 0
    while i < len(env):
        if env[i] > threshold:
            onsets.append(i)
            i += 60  # 0.3 s
        else:
            i += 1
    steps = []
    for k, on in enumerate(onsets):
        a = max(0, on * hop - int(0.012 * SR))
        end = a + int(0.45 * SR)
        if k + 1 < len(onsets):
            end = min(end, onsets[k + 1] * hop - int(0.012 * SR))
        if end - a > 0.15 * SR and end <= len(x):
            steps.append(x[a:end])
    # Keep the most typical steps: closest to the median loudness, in their original order
    rms = np.array([np.sqrt((s**2).mean()) for s in steps])
    if not len(rms):
        raise ValueError("no footsteps found: adjust start/length")
    keep = sorted(np.argsort(np.abs(np.log(rms / np.median(rms))))[:takes])
    return [steps[j] for j in keep]


def export(x: np.ndarray, dest: Path, ogg: bool) -> list[Path]:
    targets = [(dest.with_suffix(".mp3"), ["-c:a", "libmp3lame", "-b:a", BITRATE[x.shape[1]]])]
    if ogg:
        targets.append((dest.with_suffix(".ogg"), ["-c:a", "libvorbis", "-q:a", "3"]))
    for path, codec in targets:
        cmd = ["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", str(x.shape[1]), "-i", "-",
               *codec, "-map_metadata", "-1", str(path)]
        subprocess.run(cmd, input=x.astype(np.float32).tobytes(), check=True, capture_output=True)
    return [p for p, _ in targets]


def process(cue: dict, src: Path, out: Path, ogg: bool) -> list[dict]:
    x = decode(src, cue)
    rows = []
    if cue["kind"] == "loop":
        body = set_level(make_loop(x), "loop")
        pad = int(PAD_S * SR)
        clips = [(cue["out"], np.concatenate([body[-pad:], body, body[:pad]]), {"loop_start": PAD_S, "loop_seconds": round(len(body) / SR, 4)})]
    elif cue["kind"] == "steps":
        clips = [(f"{cue['out']}_{i:02d}", set_level(fade(s, 0.003, 0.06), "steps"), {}) for i, s in enumerate(find_steps(x, cue["takes"]), 1)]
    else:
        clips = [(cue["out"], set_level(fade(x, 0.02 if len(x) < 5 * SR else 1.5, 0.05 if len(x) < 5 * SR else 3.0), "oneshot"), {})]
    for name, clip, extra in clips:
        for path in export(clip, out / name, ogg):
            rows.append({"file": path.name, "kb": round(path.stat().st_size / 1024, 1), "seconds": round(len(clip) / SR, 2),
                         "peak_db": round(20 * np.log10(np.abs(clip).max()), 1), **extra,
                         "source": cue["url"], "author": cue["author"], "license": cue["license"]})
    return rows


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--raw", type=Path, default=STAGING / "raw")
    ap.add_argument("--out", type=Path, default=STAGING / "ready")
    ap.add_argument("--ogg", action="store_true", help="also write OGG Vorbis")
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)

    report, missing, failed = [], [], 0
    for cue in json.loads((HERE / "audio_sources.json").read_text())["cues"]:
        src = next(iter(sorted(args.raw.glob(f"{cue['freesound_id']}_*"))), None)
        if src is None:
            missing.append(cue)
            continue
        try:
            rows = process(cue, src, args.out, args.ogg)
        except (ValueError, subprocess.CalledProcessError) as err:
            failed += 1
            print(f"FAIL  {cue['out']}: {err}", file=sys.stderr)
            continue
        report += rows
        print(f"ok    {cue['out']}: {len(rows)} file(s), {sum(r['kb'] for r in rows):.0f} KB")
    (args.out / "report.json").write_text(json.dumps(report, indent=1))
    print(f"\nTotal {sum(r['kb'] for r in report) / 1024:.2f} MB in {args.out}")
    for cue in missing:
        print(f"not downloaded ({cue['rank']}): {cue['url']}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
