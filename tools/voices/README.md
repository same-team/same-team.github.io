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
