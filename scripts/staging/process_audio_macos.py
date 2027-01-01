#!/usr/bin/env python3
"""macOS fallback audio normalizer using Blender Python (numpy) + built-in `afconvert`.
Mirrors `scripts/staging/process_audio.py` trims, crossfades, filters, and levels without requiring ffmpeg.
Outputs compact AAC-LC (.m4a) files into `game/public/assets/audio/` + `manifest.json`.
"""
import json
import subprocess
import sys
import tempfile
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
RAW_DIR = ROOT / "assets" / "staging" / "audio" / "raw"
GEN_DIR = ROOT / "assets" / "staging" / "audio" / "generated"
OUT_DIR = ROOT / "game" / "public" / "assets" / "audio"

SR = 48000
PAD_S = 0.1
CROSSFADE_S = 2.0
PEAK_DB = {"loop": -3.0, "oneshot": -3.0, "steps": -6.0}


def db(x: float) -> float:
    return 10.0 ** (x / 20.0)


def decode_to_wav_f32(src: Path, channels: int, tmp_wav: Path) -> np.ndarray:
    """Use macOS afconvert to decode WAV/AIFF into 48 kHz 16-bit PCM WAV, then load as float64."""
    cmd = [
        "/usr/bin/afconvert",
        "-f", "WAVE",
        "-d", f"LEI16@{SR}",
        "-c", str(channels),
        str(src),
        str(tmp_wav),
    ]
    subprocess.run(cmd, check=True, capture_output=True)
    with wave.open(str(tmp_wav), "rb") as wf:
        frames = wf.readframes(wf.getnframes())
        ch = wf.getnchannels()
    data = np.frombuffer(frames, dtype=np.int16).astype(np.float64) / 32768.0
    return data.reshape(-1, ch)


def one_pole_filter(x: np.ndarray, highpass: float | None, lowpass: float | None) -> np.ndarray:
    """Simple zero-dependency first-order highpass/lowpass filter per channel."""
    out = x.copy()
    if highpass:
        rc = 1.0 / (2.0 * np.pi * highpass)
        dt = 1.0 / SR
        alpha = rc / (rc + dt)
        y = np.zeros_like(out)
        for ch in range(out.shape[1]):
            prev_x = 0.0
            prev_y = 0.0
            col = out[:, ch]
            yc = y[:, ch]
            for i in range(len(col)):
                cur = alpha * (prev_y + col[i] - prev_x)
                yc[i] = cur
                prev_x = col[i]
                prev_y = cur
        out = y
    if lowpass:
        rc = 1.0 / (2.0 * np.pi * lowpass)
        dt = 1.0 / SR
        alpha = dt / (rc + dt)
        for _ in range(2):
            y = np.zeros_like(out)
            for ch in range(out.shape[1]):
                prev_y = 0.0
                col = out[:, ch]
                yc = y[:, ch]
                for i in range(len(col)):
                    prev_y = prev_y + alpha * (col[i] - prev_y)
                    yc[i] = prev_y
            out = y
    return out


def make_loop(x: np.ndarray) -> np.ndarray:
    n = min(int(CROSSFADE_S * SR), len(x) // 4)
    t = np.linspace(0.0, np.pi / 2.0, n)[:, None]
    head = x[:n] * np.sin(t) + x[-n:] * np.cos(t)
    return np.concatenate([head, x[n:-n]])


def fade(x: np.ndarray, in_s: float, out_s: float) -> np.ndarray:
    x = x.copy()
    a, b = min(int(in_s * SR), len(x) // 2), min(int(out_s * SR), len(x) // 2)
    if a > 0:
        x[:a] *= np.linspace(0.0, 1.0, a)[:, None]
    if b > 0:
        x[-b:] *= np.linspace(1.0, 0.0, b)[:, None]
    return x


def rms_normalize(x: np.ndarray, kind: str) -> np.ndarray:
    peak = float(np.abs(x).max())
    if peak < 1e-5:
        raise ValueError("silent segment")
    if kind == "loop":
        rms = float(np.sqrt(np.mean(x * x)))
        target_rms = db(-22.0)
        gain = min(db(PEAK_DB[kind]) / peak, target_rms / max(rms, 1e-6))
    else:
        gain = db(PEAK_DB[kind]) / peak
    return np.clip(x * gain, -0.99, 0.99)


def find_steps(x: np.ndarray, takes: int) -> list[np.ndarray]:
    hop = SR // 200
    mono = np.abs(x).max(axis=1)
    trimmed = mono[: len(mono) // hop * hop].reshape(-1, hop).max(axis=1)
    threshold = np.percentile(trimmed, 99) * 0.35
    onsets, i = [], 0
    while i < len(trimmed):
        if trimmed[i] > threshold:
            onsets.append(i)
            i += 60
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
    if not steps:
        raise ValueError("no footsteps found")
    rms = np.array([np.sqrt((s * s).mean()) for s in steps])
    keep = sorted(np.argsort(np.abs(np.log(rms / np.median(rms))))[:takes])
    return [steps[j] for j in keep]


def export_m4a(x: np.ndarray, dest: Path, bitrate: int, tmp_dir: Path) -> Path:
    tmp_wav = tmp_dir / f"{dest.stem}.wav"
    pcm = (np.clip(x, -1.0, 1.0) * 32767.0).astype(np.int16)
    with wave.open(str(tmp_wav), "wb") as wf:
        wf.setnchannels(x.shape[1])
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())
    out_path = dest.with_suffix(".m4a")
    cmd = [
        "/usr/bin/afconvert",
        "-f", "m4af",
        "-d", "aac",
        "-b", str(bitrate),
        str(tmp_wav),
        str(out_path),
    ]
    subprocess.run(cmd, check=True, capture_output=True)
    return out_path


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    sources = json.loads((HERE / "audio_sources.json").read_text())["cues"]
    report = []
    with tempfile.TemporaryDirectory() as td:
        tmp_dir = Path(td)
        for cue in sources:
            if cue.get("rank") != "pick":
                continue
            src = next(iter(sorted(RAW_DIR.glob(f"{cue['freesound_id']}_*"))), None)
            if src is None:
                print(f"MISSING pick: {cue['out']} ({cue['freesound_id']})", file=sys.stderr)
                continue
            decoded = decode_to_wav_f32(src, cue["channels"], tmp_dir / f"dec_{cue['out']}.wav")
            # Trim slightly around window before filtering for fast numpy execution
            a = int(cue.get("start", 0) * SR)
            b = a + int(cue["length"] * SR)
            seg = decoded[max(0, a - SR // 2):min(len(decoded), b)]
            seg = one_pole_filter(seg, cue.get("highpass"), cue.get("lowpass"))
            offset = min(a, SR // 2)
            seg = seg[offset:offset + int(cue["length"] * SR)]
            br = 96000 if cue["channels"] == 2 else 64000

            if cue["kind"] == "loop":
                body = rms_normalize(make_loop(seg), "loop")
                pad = int(PAD_S * SR)
                clip = np.concatenate([body[-pad:], body, body[:pad]])
                out_p = export_m4a(clip, OUT_DIR / cue["out"], br, tmp_dir)
                report.append({
                    "id": cue["out"],
                    "file": out_p.name,
                    "kb": round(out_p.stat().st_size / 1024, 1),
                    "loop_start": PAD_S,
                    "loop_seconds": round(len(body) / SR, 4),
                    "source": cue["url"],
                    "author": cue["author"],
                    "license": cue["license"],
                })
                print(f"ok  {out_p.name}: {out_p.stat().st_size / 1024:.1f} KB (loop {len(body)/SR:.2f}s)")
            elif cue["kind"] == "steps":
                for i, step in enumerate(find_steps(seg, cue["takes"]), 1):
                    clip = rms_normalize(fade(step, 0.003, 0.06), "steps")
                    out_p = export_m4a(clip, OUT_DIR / f"{cue['out']}_{i:02d}", 64000, tmp_dir)
                    report.append({
                        "id": f"{cue['out']}_{i:02d}",
                        "file": out_p.name,
                        "kb": round(out_p.stat().st_size / 1024, 1),
                        "source": cue["url"],
                        "author": cue["author"],
                        "license": cue["license"],
                    })
                print(f"ok  {cue['out']}_01..06: exported")
            else:
                clip = rms_normalize(fade(seg, 0.8 if len(seg) > 5 * SR else 0.02, 2.2 if len(seg) > 5 * SR else 0.05), "oneshot")
                out_p = export_m4a(clip, OUT_DIR / cue["out"], br, tmp_dir)
                report.append({
                    "id": cue["out"],
                    "file": out_p.name,
                    "kb": round(out_p.stat().st_size / 1024, 1),
                    "source": cue["url"],
                    "author": cue["author"],
                    "license": cue["license"],
                })
                print(f"ok  {out_p.name}: {out_p.stat().st_size / 1024:.1f} KB")

    # Also copy Claude's repo-original synth cues (flagged draft/pending user review)
    for name in ("hq_lantern_hum_synth.mp3", "cue_suspicious_pulse_synth.mp3"):
        src = GEN_DIR / name
        if src.exists():
            dst = OUT_DIR / name
            dst.write_bytes(src.read_bytes())
            report.append({"id": dst.stem, "file": name, "kb": round(dst.stat().st_size / 1024, 1), "status": "draft_synth"})
            print(f"ok  {name}: {dst.stat().st_size / 1024:.1f} KB (draft synth)")

    (OUT_DIR / "manifest.json").write_text(json.dumps(report, indent=2))
    total_mb = sum(r["kb"] for r in report) / 1024.0
    print(f"\nTotal staged audio: {total_mb:.2f} MB across {len(report)} files in {OUT_DIR}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
