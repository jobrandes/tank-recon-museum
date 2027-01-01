#!/usr/bin/env python3
"""Generate the two original HQ/tension cues in assets/staging/audio/generated/ (no third-party audio).

Output is repeatable: the noise uses a fixed seed. Both files loop with the padding described in process_audio.py.
"""
import numpy as np

from process_audio import PAD_S, SR, STAGING, export


def pad(x: np.ndarray, peak_db: float) -> np.ndarray:
    x = x / np.abs(x).max() * 10 ** (peak_db / 20)
    n = int(PAD_S * SR)
    return np.concatenate([x[-n:], x, x[:n]])[:, None]


def lantern(seconds: float = 8.0) -> np.ndarray:
    """Soft burner hiss with a faint low hum. Built from whole cycles, so it loops exactly."""
    rng = np.random.default_rng(1944)
    n = int(seconds * SR)
    t = np.arange(n) / SR
    freqs = np.fft.rfftfreq(n, 1 / SR)
    shape = np.exp(-((np.log2(np.maximum(freqs, 1) / 1800)) ** 2) / 1.6)
    hiss = np.fft.irfft(shape * np.exp(2j * np.pi * rng.random(len(freqs))), n)
    hiss /= np.abs(hiss).max()
    flutter = 1 + sum(0.07 * np.sin(2 * np.pi * k / seconds * t + rng.random() * 6.28) for k in (3, 7, 13, 22))
    hum = sum(a * np.sin(2 * np.pi * f * t) for f, a in ((118, 0.05), (236, 0.03), (354, 0.012)))
    return hiss * flutter + hum


def suspicious(seconds: float = 1.6) -> np.ndarray:
    """Low double pulse. The 110-220 Hz overtones keep it audible on phone speakers."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for at, level in ((0.02, 1.0), (0.34, 0.62)):
        u = t - at
        env = np.where(u > 0, (1 - np.exp(-np.maximum(u, 0) / 0.008)) * np.exp(-np.maximum(u, 0) / 0.13), 0)
        body = sum(a * np.sin(2 * np.pi * f * u) for f, a in ((55, 1.0), (110, 0.7), (165, 0.35), (220, 0.18)))
        out += level * env * body
    tail = int(0.1 * SR)
    out[-tail:] *= np.linspace(1, 0, tail)
    return out


if __name__ == "__main__":
    folder = STAGING / "generated"
    folder.mkdir(parents=True, exist_ok=True)
    for name, audio, peak in (("hq_lantern_hum_synth", lantern(), -12), ("cue_suspicious_pulse_synth", suspicious(), -6)):
        for path in export(pad(audio, peak), folder / name, ogg=False):
            print(f"{path.name}: loopStart {PAD_S}, loop {len(audio) / SR}s, {path.stat().st_size / 1024:.0f} KB")
