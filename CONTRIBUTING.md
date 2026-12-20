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
- **Nothing here corrects the reader.** People are sensitive about how they argue, and a kit that says what they should have done will be closed. The text describes and offers: "every couple has hard moments", "any one of them is a start". It does not say "should", "do not", "wrong" or "does not work". A note under a group's name is a few words on when it is for ("For any day."), and it is left out where the name has already said it.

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
| `src/kit.json`, `src/icons.json` | The languages, the groups, their order, which phrases belong to each, and the small drawing and the hue each everyday group has on the list. |
| `src/page.html`, `src/style.css`, `src/boot.js`, `src/app.js` | The page's markup, styles and script. Nothing in them names a language. |
| `tools/build.py` | Checks the packs and writes `index.html`, `review.html`, `PHRASES.md` and the table of languages in the README. Needs only Python 3. |
| `src/sw.js`, `manifest.webmanifest`, `version.txt` | What keeps the page and its clips on a device for use with no connection, what lets it be added to a home screen, and what tells a page that is open that a newer one is published. The build writes `sw.js` with the list of files and the size of each, and gives the page a version that changes when anything it is made of does. A file that does not arrive whole is never kept: the device keeps the version it has. |
| `tools/live_check.py`, `.github/workflows/live.yml` | Every hour and after each publish, compares every file the live site serves with the repository, byte for byte. When they differ it asks GitHub Pages to rebuild, and if that does not put it right it opens an issue, which closes itself once the site is whole. It also asks the suggestion service whether a suggestion can reach GitHub, and keeps a second issue the same way. GitHub pauses an hourly job after 60 days without a commit; it turns itself back on, and every push turns it on too. |
| `.github/dependabot.yml` | Once a month, one pull request updating the GitHub Actions the checks use and one updating the browser checks' packages. Merge each when Check passes. |
| `src/review.html`, `tools/apply_review.py` | The review sheet a native speaker fills in, and the tool that records what they return. |
| `tools/generate_audio.py` | Remakes the Ukrainian clips that are out of date. `audio/uk/clips.json` records the text each clip was made from. |
| `tools/voices/` | The voices the clips are made with, and the licences they came under. |
| `tools/suggest/` | The small service behind "Suggest a phrase": a Cloudflare Worker that takes a suggestion from the page and opens an issue in a private repository, without a name. It reaches GitHub as a GitHub App, which does not expire. Its address is `"suggest"` in `src/kit.json`; while that is empty the page does not offer it. `node tools/suggest/test.mjs` checks every promise it makes; its own README says how to put it up. |
| `tests/` | Browser checks of the built page, and the README's screenshots. They need Node and Chrome. |

Edit the sources, then run `python3 tools/build.py`. `python3 tools/build.py --check` changes nothing and fails if anything is out of date, including a clip whose phrase has changed since it was made.

The build stops when a pack is missing a key, a line mixes two scripts, a placeholder is lost in translation, a Ukrainian word has no stress entry, or a phrase is not used by any group.

## How the page behaves

- **Layout.** It is laid out as a phone app, and is the same at every width. At the foot are two tabs (Phrases, Practice), and on top of them the starred phrase's bar, where a thumb reaches it. Over those is one screen at a time, which is the only thing that scrolls. In the top right of each screen are the choices, as marks: the reader's language by a short name (on the list and on Practice), and two signs for who is speaking and to whom. A press on a mark turns it to the other choice, and it counts at once; there is no settings screen. Phrases opens on the list of the eleven groups: one row to a group, with a small drawing and its name in the two languages, the three steps numbered under their own name, faith in a list of its own after them, and About at its foot. A press on a group opens it on a screen of its own: the way back, the pace and the signs across the top, the group's name set large (and, for a step, which of the three it is), one line on what it is for, and a pad for each of its phrases. Back returns to the list, and so do the phone's back gesture, the Escape key and a press on Phrases; opening a group adds one step to the browser's history and never more. Any number of phrases can be starred: the first is the one in the bar, a count beside it opens them all on a screen of their own, and a group shows its starred phrases first the next time it is opened (never while it is open, so nothing moves under a press). Every screen is one column, which stops at a width that is easy to read across and sits in the middle of a wider window; where a window is wide and short the two parts of the list sit side by side, and where it has room to spare a group's pads and phrases are set a step larger.
- **Under a finger.** The page should feel like an app on a phone. A double tap never zooms (two fingers still do). A phrase's pad is one thing to press, from its left edge to its star: a press anywhere on it, or on the starred phrase's bar, plays the phrase. While it plays, the pad wears a ring and its play mark is filled. Every control is at least 44px to press. What has to be at hand is in view without scrolling: the eight everyday groups on every phone (and all eleven in a window as tall as a phone held upright), a practice card's buttons, and the choices in the top right. The ring round the focused control is drawn after a key press and not after a touch; on a pad it goes round the whole pad. A change of screen made by a press is the one thing that moves, and it moves little: the new screen fades in while it settles a finger's width from the side it will go back to (drawn as one picture, a view transition, where the browser can), and the old one only fades.
- **New versions.** A page that is opened is always the newest the network has. A page left open, as an app on a phone is, asks `version.txt` when it comes back to the front whether what is published is still what it is, and if not it starts again as the new one, once for each version. The version is a number worked out from everything the page is made of; About shows it, and `python3 tools/build.py --check` prints it.
- **Practice.** A phrase you knew comes back after a longer gap each time (one day, then two, four, eight, sixteen). One you missed comes back a few cards later, and one you needed to hear first comes back after the same gap as before. Progress is kept in the browser.
- **Audio.** Both languages play from the clips in `audio/<code>/`, in a male or a female voice to match the speaker. A language with no clips is read by the device's own voice; where the device has none for it, the play buttons are hidden.
- **Highlighting.** While a phrase plays, each word is marked as it is said, the way a phone marks the words it reads aloud: a soft tint behind it and a line under it, in the group's colour. The words keep their own colour. The clips carry no timings, so the pace is estimated from each clip's length and given the rhythm of speech: a stressed vowel lasts longest, then a vowel, then a consonant. It is a model, not a measurement.

## Audio

The Ukrainian clips are machine-generated with [HolosTTS](https://github.com/patriotyk/HolosTTS) (MIT) and two voices from the [HolosTTS Ukrainian CC0 Voices](https://huggingface.co/datasets/Morkon/holos-voices-uk-cc0) pack. The two voices are kept in `tools/voices/`, so a clip can be remade in the same voice. HolosTTS's built-in voices are deliberately not used, because its author says they were taken without their owners' consent.

The English clips are machine-generated with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0), in its own voices (the male one is a blend of two), because HolosTTS speaks Ukrainian only. Kokoro's documentation says the model was trained on permissively licensed and public-domain audio and on audio generated by other speech models, with no cloned voices; it does not say where each voice came from. Both English voices are finished warmer than the model gives them, so that they sit beside the Ukrainian ones: said slowly, set a little lower, with less of the bright top of the sound and more of its body. The settings are `SPEED`, `LOWER` and `TONE` in `tools/generate_audio.py`, chosen by ear.

To remake clips, run `tools/generate_audio.py` (`--lang en` for English); the script's header lists what each language needs. It remakes only the clips whose text or stress has changed, and prints the silence it measured around the words: the page lights the words by those times, which are `"lead"` and `"tail"` under `"audio"` in the language pack. The stress of every Ukrainian word is pinned in the `"stress"` list in `lang/uk.json`, and the clips and the transliteration's accents both come from that list.

## Change the page

The page is `src/page.html`, `src/style.css`, `src/boot.js` and `src/app.js`; the build joins them into `index.html`. These rules hold everywhere:

- **Each language on its own line.** Two languages never share a line: not in a heading, a label, a note or a menu item. Product names that cannot be translated go on a line of their own.
- **One layout, the phone's, at every width.** A wider window gets the same column in its middle and larger type; it never gets an arrangement of its own. The tabs at the foot and the starred phrase's bar on top of them stay where they are on every screen, and line up with the column. They lie beside the screen that scrolls and never over it.
- **One thing per screen, and as little on it as will do.** The list shows the groups and no phrases; a group's screen shows that group and no other; the choices are three marks in the top right, and the small print lives in About. Follow the device for what it already has a setting for (light or dark, less motion, text size); do not add a switch for it. A new control or a new line of text has to earn its place: the page is meant to be simple, calm and warm, and quick to read in a hard moment.
- **Colour helps find a group, and is never the only sign.** Each everyday group has a hue in `src/kit.json`; the styles make four shades from it by one formula (a wash, an ink, a live shade for what is playing, a mark for the words said), the same lightness and strength for every hue, cool at the top of the list and warm at its foot. The drawing and the name always say the same thing. The three steps keep the kit's own colour, as one path.
- **What is pressed has a shape, and one thing is loudest.** Rows, pads, capsules and buttons are filled shapes; underlined text is kept for links out of the kit. On each screen one thing carries the full accent colour as a fill (the starred phrase's play button, the button that moves a card on). A state is never shown by hue alone: the tab that is showing wears a bar, a choice that is made is filled, a star that is given is solid.
- **Little motion, and none when asked.** Write every movement inside `@media (prefers-reduced-motion: no-preference)`, keep it under 24px and half a second, and never slide, zoom or turn a whole screen. The styles end with a rule that switches off every animation and transition for a reader who asks for less; do not write around it.
- **Nothing in the page names a language.** There is the reader's own language and the one being learned. Text comes from the packs.
- **Nothing moves under the reader.** Pointing at a control, pressing it, focusing it or switching it on changes colour at most. Weight, size and spacing never depend on a state, because a heavier word is a wider one and everything beside it moves. A label that changes keeps the room of its longest form.
- **It works without scripts and in print**, as one long list.
- **Six type sizes**, `--t0` to `--t5`, and no sizes in between. **Four grounds and three colours of text** (`--bg`, `--surface`, `--fill`, `--wash`; `--ink`, `--soft`, `--tint`), and every one of the three is at least 7:1 on every one of the four, in light and in dark.
- **Accessible to the strictest standard.** See [Accessibility](#accessibility).
- **Nothing leaves the browser unless the reader sends it.** No analytics, no accounts, no network requests other than the page's own files, with one exception that the reader makes: "Suggest a phrase" sends the words they wrote, the kit's version and their two languages, when they press Send, and says so on the form.

Before opening a pull request:

```
python3 tools/build.py --check
cd tests && npm install && npm test
```

`npm test` opens the built page in a local Chrome at twenty window sizes, in both directions, and checks those rules, then checks the journeys through the page, that nothing moves when a control is touched, that the starred phrase's bar keeps its height and shows every phrase whole, that every control answers a finger on a phone, that the page works with no connection and renews itself when a new version is published, and the measures of accessibility below. A browser on a desk can check the rules the page sets for touch; only a phone shows how they feel. The size sweep runs a second time with wider letters, as another system's fonts would set them. It makes no sound. The checks run at once, each in its own browser with a few windows open side by side, and every one runs even when another fails; each reports whole, in order, with its time, and the run fails if any did. `node run.js sweep still` runs only those, and `JOBS=1` opens one window at a time. The checks ask the page for no motion, as a reader can, and judge where things come to rest; the one about motion asks for it. `npm run shots` writes screenshots of the main states to `tests/out/` for a before and after. If your change alters how the page looks, run `npm run readme-images` to retake the README's pictures. If Chrome is not in a usual place, set `CHROME=/path/to/chrome`.

## Accessibility

The page is built to WCAG 2.2 at level AAA, which includes every A and AA criterion. `tests/aaa.js` measures what a machine can, on every screen, in light and in dark, in both directions:

- **Contrast (1.4.6, 1.4.11, 1.4.1).** Every piece of text is at least 7:1 against what is behind it (4.5:1 from 24px up), in every state: at rest, playing, chosen, and a button that cannot be pressed yet. Every drawing that says something is at least 3:1. The tab that is showing and the choice that is made differ by more than hue.
- **Targets (2.5.5).** Every control is at least 44 by 44 CSS px. A pad's play mark is judged as its pad, which is what is pressed.
- **Focus (2.4.12, 2.4.13).** The ring round the focused control is 3px, at least 3:1, and whole inside the window; nothing lies over the screen that scrolls except the top of a group's screen, and a control that takes focus is scrolled clear of that.
- **Time (2.2.3).** Nothing leaves on a timer. A message stays until the reader closes it or moves on.
- **Reading (1.4.8, 1.4.12, 2.4.10).** Sentences have 1.5 line spacing, stand apart by half as much again, and run to no more than 80 characters. With a reader's own text spacing nothing is cut or runs off the screen. Every screen has a heading.
- **Motion (2.3.3, 2.2.2, 2.3.1).** With the device's setting for less motion on (the one for motion sickness), nothing animates at all: no slide, no fade, no scale, and a change of screen, a press and a word being said all happen at once, by colour alone. The check walks a whole journey and fails on any animation. Without that setting the motion is still small, for the many readers who are sensitive to it and have never found the setting: a press may move something 24px at most, for under half a second, once. Nothing crosses the screen, zooms, turns or loops; nothing moves with scrolling (no parallax) or on its own; and nothing flashes: a word that is marked stays marked until the phrase ends.

What no machine has judged, and so is not claimed: how the page reads with VoiceOver or TalkBack on a real phone; whether every sentence is plain enough (3.1.5), in either language; and how it behaves under a browser's own zoom on every device. A person has to check those. If you use a screen reader and something is wrong or awkward, please open an issue.

A change to the page keeps these: a new colour is added to the palette only with its contrast worked out, a new control is 44px, and a new message does not time out.

## Licence

By contributing you agree that your contribution is released under [CC BY 4.0](LICENSE), like the rest of the kit.
