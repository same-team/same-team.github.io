"""Measure candidate voices for tools/generate_audio.py, without anyone listening.

    python tools/voice_lab.py --recording me.wav --voices candidates.npz [--pack voices.npz] [--takes 2]

For every voice in candidates.npz it says a few of the kit's sentences and reports, averaged:

    like     how close the result sounds to the recording, by the model's own voice encoder
             (1 is the same voice; the pack's voices score about 0.85 against themselves)
    steady   how periodic the voiced sound is (hoarse, buzzy or noisy speech scores low)
    pitch    median pitch in Hz, to set beside the recording's
    span     how far the pitch moves, in semitones (flat, robotic speech has a small span)
    rate     syllables a second while speaking
    bright   energy from 2 to 8 kHz against the whole, in dB (muffled speech is low)
    spread   how much takes differ from one another (the model is not the same twice)

These numbers rank candidates; they do not say a voice is good. A person has to hear the
winner. Needs the environment of generate_audio.py plus `pip install holos-tts`.
"""
import argparse
import io
import os
import subprocess
import tempfile

import numpy as np
import soundfile as sf
import torch
from holos.models import VoiceEncoder
from holos_mlx import HolosTTS
from ipa_uk import ipa
from ukrainian_word_stress import Stressifier

SENTENCES = [
    "Мені́ з тобо́ю пощасти́ло.",
    "Ми одна́ кома́нда.",
    "Дай мені́ два́дцять хвили́н. По́тім усе́ ви́рішимо.",
    "Мені́ здає́ться, ми не зрозумі́ли одне́ о́дного.",
    "Дя́кую, що ти є.",
]
SR = 24000


def frames(a, seconds=0.04):
    n = int(seconds * SR)
    floor = 0.3 * np.sqrt((a ** 2).mean())
    for i in range(0, len(a) - n, n):
        x = a[i:i + n]
        if np.sqrt((x ** 2).mean()) >= floor:
            yield x * np.hanning(n)


def voicing(a):
    """Pitch of each voiced frame, and how periodic the frames are."""
    lo, hi = int(SR / 400), int(SR / 60)
    pitch, peak = [], []
    for x in frames(a):
        c = np.correlate(x, x, "full")[len(x) - 1:]
        c = c / (c[0] + 1e-9)
        k = lo + int(np.argmax(c[lo:hi]))
        peak.append(c[k])
        if c[k] > 0.5:
            pitch.append(SR / k)
    return np.array(pitch), float(np.mean(peak))


def bright(a):
    s = np.abs(np.fft.rfft(a)) ** 2
    f = np.fft.rfftfreq(len(a), 1 / SR)
    return 10 * np.log10(s[(f > 2000) & (f < 8000)].sum() / s.sum())


def spoken(a):
    """Seconds of the clip that are speech."""
    n = int(0.02 * SR)
    e = np.array([np.sqrt((a[i:i + n] ** 2).mean()) for i in range(0, len(a) - n, n)])
    return (e > 0.08 * e.max()).sum() * 0.02


def measure(a, text):
    pitch, steady = voicing(a)
    lo, hi = np.percentile(pitch, [10, 90])
    vowels = sum(text.lower().count(v) for v in "аеєиіїоуюя")
    return {"steady": steady, "pitch": float(np.median(pitch)), "span": 12 * np.log2(hi / lo),
            "rate": vowels / spoken(a), "bright": bright(a)}


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--recording", required=True)
    p.add_argument("--voices", required=True)
    p.add_argument("--pack", help="a voice pack to report beside the candidates, as a yardstick")
    p.add_argument("--pack-voice", action="append", default=[])
    p.add_argument("--takes", type=int, default=2)
    p.add_argument("--speed", type=float, default=1.0)
    a = p.parse_args()

    encoder, model, stressify = VoiceEncoder("patriotyk/HolosTTS", device="cpu"), HolosTTS(), Stressifier()

    def embed(wave):
        with tempfile.NamedTemporaryFile(suffix=".wav") as f:
            sf.write(f.name, wave, SR)
            with torch.inference_mode():
                return encoder(f.name).squeeze().numpy()

    def like(x, y):  # the first half of a voice is its sound; the second, its manner of speaking
        x, y = x[:128], y[:128]
        return float(x @ y / np.linalg.norm(x) / np.linalg.norm(y))

    raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", a.recording, "-ac", "1", "-ar", str(SR), "-af",
                          "highpass=f=70,silenceremove=stop_periods=-1:stop_duration=0.35:stop_threshold=-38dB,dynaudnorm=p=0.7:m=5",
                          "-f", "wav", "-"], capture_output=True, check=True).stdout
    wave, _ = sf.read(io.BytesIO(raw))
    pieces = [wave[i:i + 12 * SR] for i in range(0, len(wave) - 12 * SR + 1, 10 * SR)]
    target = np.mean([embed(x) for x in pieces], axis=0)
    mine = measure(wave, "")
    print("%-34s %5s %6s %5s %5s %5s %6s %6s" % ("", "like", "steady", "pitch", "span", "rate", "bright", "spread"))
    print("%-34s %5s %6.3f %5.0f %5.1f %5s %6.1f" % ("the recording", "", mine["steady"], mine["pitch"], mine["span"], "", mine["bright"]))

    voices = {}
    if a.pack:
        z = np.load(a.pack, allow_pickle=False)
        for name, v in zip(map(str, z["names"]), z["values"]):
            if name in a.pack_voice:
                voices["pack: " + name] = v
    z = np.load(a.voices, allow_pickle=False)
    voices.update(zip(map(str, z["names"]), z["values"]))

    for name, v in voices.items():
        rows, likes = [], []
        for text in SENTENCES:
            for _ in range(a.takes):
                out = np.asarray(model.generate(ipa(stressify(text)), voice=v, speed=a.speed)).squeeze()
                out = out / np.abs(out).max() * 0.7
                rows.append(measure(out, text))
                likes.append(like(embed(out), target))
        mean = {k: np.mean([r[k] for r in rows]) for k in rows[0]}
        print("%-34s %5.2f %6.3f %5.0f %5.1f %5.1f %6.1f %6.3f" % (name[:34], np.mean(likes), mean["steady"], mean["pitch"],
                                                                    mean["span"], mean["rate"], mean["bright"], np.std(likes)))
