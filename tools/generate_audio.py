"""Generate the kit's Ukrainian audio clips with HolosTTS (MIT) and CC0 voices.

Reads the Ukrainian pack, ../lang/uk.json, and writes audio/uk/<voice>/<id>.mp3 for a
female and a male voice. Needs an Apple-silicon Mac, ffmpeg, and a Python environment with:

    pip install holos-tts-mlx soundfile \
        git+https://github.com/patriotyk/ukrainian-word-stress.git \
        git+https://github.com/patriotyk/ipa-uk.git

and voices.npz from https://huggingface.co/datasets/Morkon/holos-voices-uk-cc0
(per its documentation, CC0-1.0 voices cloned from Mozilla Common Voice
recordings). HolosTTS's own preset voices are not used: its author says they
were taken without their owners' consent.

    python tools/generate_audio.py --voices /path/to/voices.npz          only the clips that are out of date
    python tools/generate_audio.py --voices /path/to/voices.npz --all    every clip

audio/uk/clips.json records the text each clip was made from. A clip is out of date when
its file is missing or the pack's text or stress for it has changed; the build reports
those, and this script remakes them and updates the record.

Gendered phrases: where the verb agrees with the speaker, the male voice says
the masculine form and the female voice the feminine one. Where it agrees with
the listener, each voice records both forms (<id>-m.mp3, <id>-f.mp3).

Stress is not left to the stress marker, which gets some words wrong: every word of
more than one syllable is pinned in the pack's "stress" list, with + after the stressed
vowel. The page's transliteration takes its accents from the same list. Stress can depend
on the neighbouring words (цього́, but до цьо́го), so the list holds the form these phrases use.
"""
import argparse
import json
import os
import subprocess
import tempfile
from unicodedata import normalize

import numpy as np
import soundfile as sf
from holos_mlx import HolosTTS
from ipa_uk import ipa
from ukrainian_word_stress import Stressifier

from stress import clips

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VOICES = {
    "female": "Жіноче сопрано · доросле · тепле",
    "male": "Чоловічий баритон · молодий · дзвінкий",
}
# Each voice at the pace that suits it: a learner's pace, a little under the voice's own.
SPEED = {"female": 0.92, "male": 1.05}

PAD_BEFORE, PAD_AFTER, PEAK = 0.12, 0.25, 0.7

p = argparse.ArgumentParser()
p.add_argument("--voices", required=True, help="path to the CC0 voices.npz")
p.add_argument("--female", default=VOICES["female"])
p.add_argument("--male", default=VOICES["male"])
p.add_argument("--all", action="store_true", help="remake every clip, not only the ones out of date")
p.add_argument("--speed", type=float, default=None, help="one pace for both voices, in place of each voice's own")
p.add_argument("--model-cache", default=None)
p.add_argument("--out", default=os.path.join(ROOT, "audio", "uk"))
a = p.parse_args()

pack = np.load(a.voices, allow_pickle=False)
vectors = dict(zip(map(str, pack["names"]), pack["values"]))
model = HolosTTS(cache_dir=a.model_cache)
stressify = Stressifier()


with open(os.path.join(ROOT, "lang", "uk.json"), encoding="utf-8") as f:
    pack = json.load(f)
wanted = clips(pack["phrases"], pack["stress"])
record_path = os.path.join(a.out, "clips.json")
record = {}
if os.path.exists(record_path):
    with open(record_path, encoding="utf-8") as f:
        record = json.load(f)

made = 0
for gender, name in (("female", a.female), ("male", a.male)):
    os.makedirs(os.path.join(a.out, gender), exist_ok=True)
    for key, pinned in wanted.items():
        if not key.startswith(gender + "/"):
            continue
        dest = os.path.join(a.out, key + ".mp3")
        if not a.all and record.get(key) == pinned and os.path.exists(dest):
            continue
        text = normalize("NFKC", pinned.replace("+", chr(0x301)))
        phonemes = ipa(stressify(text))
        audio = np.asarray(model.generate(phonemes, voice=vectors[name], speed=a.speed or SPEED[gender])).squeeze()
        sr = model.sample_rate
        audio = audio / np.abs(audio).max() * PEAK
        audio = np.concatenate([np.zeros(int(PAD_BEFORE * sr)), audio, np.zeros(int(PAD_AFTER * sr))])
        with tempfile.NamedTemporaryFile(suffix=".wav") as wav:
            sf.write(wav.name, audio, model.sample_rate)
            subprocess.run(
                ["ffmpeg", "-y", "-loglevel", "error", "-i", wav.name,
                 "-ac", "1", "-ar", "24000", "-b:a", "64k",
                 "-map_metadata", "-1", dest],
                check=True,
            )
        record[key] = pinned
        made += 1
        print(f"{key:36s} {len(audio) / model.sample_rate:4.1f}s  {phonemes}")

# Forget clips the pack no longer asks for, and keep the record in a stable order.
record = {key: record[key] for key in sorted(wanted) if key in record}
with open(record_path, "w", encoding="utf-8") as f:
    json.dump(record, f, ensure_ascii=False, indent=2)
    f.write("\n")
print(f"made {made} of {len(wanted)} clips")
