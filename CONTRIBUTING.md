# Contributing

Thank you for helping. The most useful contribution is a native speaker reading the phrases in their language and saying which ones a real person would not say.

## Review a language (no code needed)

Open `review.html` in a browser. It lists every phrase in your language with its audio. For each one, say whether it sounds natural and whether each voice sounds right; where it does not, say what you would say instead. Your answers stay in your browser. When you finish, press the button at the bottom, paste the result into an issue or a message, and send it.

A maintainer records it with `python3 tools/apply_review.py result.json`, which marks what you approved as reviewed and lists what you would change.

## Correct a phrase (no code needed)

Open an issue with the "Correct a phrase" form. Say which phrase, what you would say instead, and why. You do not need to edit any file.

If you prefer to edit: the text lives in `lang/<code>.json`. Change the line, run `python3 tools/build.py`, and open a pull request.

For Ukrainian there are two more things:

- **Stress.** Every Ukrainian word of more than one syllable needs an entry in the `"stress"` list, with `+` after the stressed vowel (`"дякую": "дя+кую"`). The build tells you which word is missing. Stress can depend on the neighbouring words, so give the form the phrase uses.
- **Audio.** A changed phrase needs a new clip. You do not have to make it: the check will report the clip as out of date, and a maintainer will remake it on your pull request with `tools/generate_audio.py`.

## What makes a good phrase

- **It is what a person would say.** Each phrase is the plain thing a speaker of that language says for the idea, not a word-for-word translation of another language's line.
- **It is short.** It has to come out when someone is flooded. If it does not fit on one breath, it is too long.
- **It is first person and makes no demand.** "I need a moment", not "calm down".
- **It avoids marking gender where the language allows.** Where it cannot, give both forms (see below).
- **It is the kit's own.** The group names follow Dr. John Gottman's Repair Checklist, but the phrases are not copied from it. Do not paste lines from the checklist or from any other published list.

A new phrase needs a line in every pack, and for Ukrainian its stress entries and clips. Open an issue first, so the wording can be agreed before the work is done.

A phrase's id is what a reader's star and practice are saved under. When a phrase is taken out and another takes its place, add the pair to `"replaced"` in `src/kit.json` (`"old-id": "new-id"`): a star on the old one moves to the new one.

## Add a language

Everything a language needs is in one file.

1. Copy `lang/en.json` to `lang/<code>.json` and translate every value. Leave the keys alone.
2. Where a phrase changes with the speaker's or the listener's gender, give both forms: `{"agrees": "speaker", "m": "…", "f": "…"}`. Prefer wording that needs neither.
3. Set `"audio"`: `{"kind": "device", "locale": "xx-XX"}` to use the reader's device voice, or `{"kind": "clips", "review": "machine draft", "lead": {"female": 0.2, "male": 0.2}, "tail": 0.4}` if you add recordings under `audio/<code>/female` and `audio/<code>/male`.
4. Set `"review"` honestly: `"machine draft"` until a native speaker has read every line, then `"reviewed"`.
5. Add the code to `"languages"` in `src/kit.json` and run `python3 tools/build.py`.

## How it is put together

| | |
|---|---|
| `lang/<code>.json` | One pack per language: its phrases, group names, notes, interface text and About text. The Ukrainian pack also holds the stress of every word. |
| `src/kit.json` | The languages, the groups, their order, and which phrases belong to each. |
| `src/page.html`, `src/style.css`, `src/boot.js`, `src/app.js` | The page's markup, styles and script. Nothing in them names a language. |
| `tools/build.py` | Checks the packs and writes `index.html`, `review.html`, `PHRASES.md` and the table of languages in the README. Needs only Python 3. |
| `src/sw.js`, `manifest.webmanifest` | What keeps the page and its clips on a device for use with no connection, and what lets it be added to a home screen. The build writes `sw.js` with the list of files and a version that changes when any of them does. |
| `src/review.html`, `tools/apply_review.py` | The review sheet a native speaker fills in, and the tool that records what they return. |
| `tools/generate_audio.py` | Remakes the Ukrainian clips that are out of date. `audio/uk/clips.json` records the text each clip was made from. |
| `tools/voices/` | The voices the clips are made with, and the licences they came under. |
| `tests/` | Browser checks of the built page, and the README's screenshots. They need Node and Chrome. |

Edit the sources, then run `python3 tools/build.py`. `python3 tools/build.py --check` changes nothing and fails if anything is out of date, including a clip whose phrase has changed since it was made.

The build stops when a pack is missing a key, a line mixes two scripts, a placeholder is lost in translation, a Ukrainian word has no stress entry, or a phrase is not used by any group.

## How the page behaves

- **Layout.** It is laid out as a phone app, and is the same at every width. The starred phrase is a bar across the top and Phrases and Practice are tabs across the foot. Between them is one screen at a time. The first lists the ten groups, as a grid of pads, with the three steps under their own name. A press on a group opens it on a screen of its own: the way back and the pace across the top, the group's name set large, one line on what it is for, and a pad for each of its phrases. Back returns to the list, and so do the phone's back gesture, the Escape key and a press on Phrases; opening a group adds one step to the browser's history and never more. Every screen is one column, which stops at a width that is easy to read across and sits in the middle of a wider window; where a window has room to spare, a group's pads and phrases are set a step larger. A screen scrolls only if its window is too small for it. In print it is one long list in the two chosen languages; without JavaScript it lists every language.
- **Under a finger.** The page should feel like an app on a phone. A double tap never zooms (two fingers still do). A phrase's pad is one thing to press, from its left edge to its star: a press anywhere on it, or on the starred phrase's bar, plays the phrase, and the pad is lit while it plays. Every control is about a fingertip to press. What has to be at hand is in view without scrolling: every group's name on the list, a practice card's buttons, and the button under the choices. The ring round the focused control is drawn after a key press and not after a touch; on a pad it goes round the whole pad.
- **Practice.** A phrase you knew comes back after a longer gap each time (one day, then two, four, eight, sixteen). One you missed comes back a few cards later, and one you needed to hear first comes back after the same gap as before. Progress is kept in the browser.
- **Audio.** Both languages play from the clips in `audio/<code>/`, in a male or a female voice to match the speaker. A language with no clips is read by the device's own voice; where the device has none for it, the play buttons are hidden.
- **Highlighting.** While a phrase plays, its letters change colour as they are said. The clips carry no timings, so the pace is estimated from each clip's length and given the rhythm of speech: a stressed vowel lasts longest, then a vowel, then a consonant. It is a model, not a measurement.

## Audio

The Ukrainian clips are machine-generated with [HolosTTS](https://github.com/patriotyk/HolosTTS) (MIT) and two voices from the [HolosTTS Ukrainian CC0 Voices](https://huggingface.co/datasets/Morkon/holos-voices-uk-cc0) pack. The two voices are kept in `tools/voices/`, so a clip can be remade in the same voice. HolosTTS's built-in voices are deliberately not used, because its author says they were taken without their owners' consent.

The English clips are machine-generated with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0), in its own voices (the male one is a blend of two), because HolosTTS speaks Ukrainian only. Kokoro's documentation says the model was trained on permissively licensed and public-domain audio and on audio generated by other speech models, with no cloned voices; it does not say where each voice came from.

To remake clips, run `tools/generate_audio.py` (`--lang en` for English); the script's header lists what each language needs. It remakes only the clips whose text or stress has changed, and prints the silence it measured around the words: the page lights the words by those times, which are `"lead"` and `"tail"` under `"audio"` in the language pack. The stress of every Ukrainian word is pinned in the `"stress"` list in `lang/uk.json`, and the clips and the transliteration's accents both come from that list.

## Change the page

The page is `src/page.html`, `src/style.css`, `src/boot.js` and `src/app.js`; the build joins them into `index.html`. These rules hold everywhere:

- **Each language on its own line.** Two languages never share a line: not in a heading, a label, a note or a menu item. Product names that cannot be translated go on a line of their own.
- **One layout, the phone's, at every width.** A wider window gets the same column in its middle and larger type; it never gets an arrangement of its own. The bar at the top and the tabs at the foot stay where they are on every screen, and line up with the column.
- **One thing per screen.** The list shows the groups and no phrases; a group's screen shows that group and no other. A screen that shows everything at once has no order to read it in.
- **What is pressed has a shape, and one thing is loudest.** Pads, capsules and buttons are filled shapes; underlined text is kept for links out of the kit. On each screen one thing carries the full accent colour as a fill (the starred phrase's play button, a pad while it plays, the button that moves a card on). The tabs mark where you are with a tint, not a block.
- **Nothing in the page names a language.** There is the reader's own language and the one being learned. Text comes from the packs.
- **Nothing moves under the reader.** Pointing at a control, pressing it, focusing it or switching it on changes colour at most. Weight, size and spacing never depend on a state, because a heavier word is a wider one and everything beside it moves. A label that changes keeps the room of its longest form.
- **It works without scripts and in print**, as one long list.
- **Five type sizes**, `--t1` to `--t5`, and no sizes in between.
- **Nothing leaves the browser.** No analytics, no accounts, no network requests other than the page's own files.

Before opening a pull request:

```
python3 tools/build.py --check
cd tests && npm install && npm test
```

`npm test` opens the built page in a local Chrome at twenty window sizes, in both directions, and checks those rules, then checks the journeys through the page, that nothing moves when a control is touched, that the starred phrase's bar keeps its height and shows every phrase whole, that every control answers a finger on a phone, and that the page works with no connection. A browser on a desk can check the rules the page sets for touch; only a phone shows how they feel. The size sweep runs a second time with wider letters, as another system's fonts would set them. It makes no sound. The checks ask the page for no motion, as a reader can, and judge where things come to rest; the one about motion asks for it. `npm run shots` writes screenshots of the main states to `tests/out/` for a before and after. If your change alters how the page looks, run `npm run readme-images` to retake the README's pictures. If Chrome is not in a usual place, set `CHROME=/path/to/chrome`.

## Licence

By contributing you agree that your contribution is released under [CC BY 4.0](LICENSE), like the rest of the kit.
