"""Make a HolosTTS voice from a recording of one person, for tools/generate_audio.py.

    python tools/make_voice.py recording.wav --name "My voice" --out my-voice.npz
    python tools/generate_audio.py --voices my-voice.npz --male "My voice"

The recording is the speaker alone, with no music and no one else talking: about a minute
of ordinary speech in a quiet room. Any format ffmpeg reads will do. Only record a voice
with its owner's consent. Needs the same environment as generate_audio.py, plus:

    pip install holos-tts

The file written holds one voice in the format of the CC0 voice pack: names and values.
"""
import argparse
import os
import subprocess
import tempfile

import numpy as np
import soundfile as sf
import torch
from holos.models import VoiceEncoder

p = argparse.ArgumentParser()
p.add_argument("recording")
p.add_argument("--name", required=True)
p.add_argument("--out", required=True)
a = p.parse_args()

encoder = VoiceEncoder("patriotyk/HolosTTS", device="cpu")
with tempfile.TemporaryDirectory() as tmp:
    # One channel at the model's rate, with the rumble and the pauses taken out and the level
    # evened: a recording read from a page is full of gaps, and the voice copies them as slowness.
    clean = os.path.join(tmp, "clean.wav")
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", a.recording, "-ac", "1", "-ar", "24000", "-af",
                    "highpass=f=70,silenceremove=stop_periods=-1:stop_duration=0.35:stop_threshold=-38dB,dynaudnorm=p=0.7:m=5",
                    clean], check=True)
    wave, rate = sf.read(clean)
    # The voice is the average over overlapping stretches of the recording, which steadies it:
    # no one stretch, with its own mood and pace, decides how the voice sounds.
    parts = []
    for start in range(0, max(1, len(wave) - 12 * rate + 1), 10 * rate):
        piece = os.path.join(tmp, "piece.wav")
        sf.write(piece, wave[start:start + 12 * rate], rate)
        with torch.inference_mode():
            parts.append(encoder(piece).squeeze().cpu().numpy())
voice = np.mean(parts, axis=0).astype(np.float32)
np.savez(a.out, names=np.array([a.name]), values=voice[None, :])
print("wrote %s: one voice from %d stretches of %.0f seconds of speech" % (a.out, len(parts), len(wave) / rate))
