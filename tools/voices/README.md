# The two voices

`voices.npz` holds the two voices the Ukrainian clips are made with, so `tools/generate_audio.py` can remake any clip in the same voice without a download.

| In the kit | Name in the pack |
|---|---|
| Female | Жіноче сопрано · доросле · тепле |
| Male | Чоловічий баритон · молодий · дзвінкий |

Both are copied unchanged from `voices.npz` in the [HolosTTS Ukrainian CC0 Voices](https://huggingface.co/datasets/Morkon/holos-voices-uk-cc0) pack, fetched on 3 December 2026. That file's SHA-256 was `b42ed51688ca0f58708f14512b36bfef457c0fc80143b2ce0548903045b369f4`, the one the pack publishes. The pack's other 27 voices are not here: the kit has no use for them.

`LICENSE` is the pack's own, unchanged: CC0-1.0. Its documentation says the voices are synthetic, made with HolosTTS from recordings donated to Mozilla Common Voice.

A voice is 256 numbers, in the same layout as the pack's file (`names`, `values`). To try another voice, pass the whole pack:

```
python tools/generate_audio.py --voices /path/to/voices.npz --male "Чоловічий баритон · зрілий · теплий" --out /tmp/try
```

When a voice changes, remake every clip of that voice and replace its row here.

## English

The English clips are made with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0), in its own voices, named in `VOICES` in `tools/generate_audio.py`: `af_heart` for the female voice, and for the male a blend of `am_liam` and `am_fenrir`, seven parts to three, with the stop consonants the model rushes given twice the time (`STOPS` in the same file). The three voice files are in `kokoro/`, copied unchanged from the model's repository (revision `f3ff357`) with its licence, and the generator uses them; any other voice is fetched by name the first time it is used.

| File | SHA-256 |
|---|---|
| `af_heart.pt` | `0ab5709b8ffab19bfd849cd11d98f75b60af7733253ad0d67b12382a102cb4ff` |
| `am_liam.pt` | `c82550757ddb31308b97f30040dda8c2d609a9e2de6135848d0a948368138518` |
| `am_fenrir.pt` | `98e507eca1db08230ae3b6232d59c10aec9630022d19accac4f5d12fcec3c37a` |

Each begins with the eight characters the model's own list of voices gives for it.
