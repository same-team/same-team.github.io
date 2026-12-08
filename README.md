# Same Team<br>Одна команда

Words for making peace, for couples who speak different languages.

**[Open Same Team](https://same-team.github.io/)**

[![Check](https://github.com/same-team/same-team.github.io/actions/workflows/check.yml/badge.svg)](https://github.com/same-team/same-team.github.io/actions/workflows/check.yml) [![License: CC BY 4.0](https://img.shields.io/badge/license-CC%20BY%204.0-96462a.svg)](LICENSE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/page-dark.png">
  <img src="docs/images/page-light.png" alt="The Same Team page on a wide screen. A menu of ten groups sits beside the group “Sorry”, which shows three Ukrainian phrases, each with a transliteration, its English meaning and a play button. The second phrase is playing, and its first words have changed colour.">
</picture>

Same Team is a language tool: a short list of phrases for making peace that a couple agrees on ahead of time, so that when it is hard to think, both already know what to say. Each partner sees the phrases in the language they are learning, with the meaning in their own. It comes in Ukrainian and English, and works in both directions.

When people are flooded or stressed, recall drops, and many bilingual speakers fall back to their first language. Having the words ready in that language means no one has to translate their feelings in a hard moment.

## What is in it

<p align="center">
  <img src="docs/images/phone-menu.png" width="250" alt="On a phone: the couple’s starred phrase at the top, then the menu of groups, each named in both languages.">
  <img src="docs/images/phone-group.png" width="250" alt="On a phone: the group “Let’s pause” with three phrases. One is playing, with its first words lit.">
  <img src="docs/images/phone-practice.png" width="250" alt="On a phone: a practice card. The English meaning is small at the top and the Ukrainian phrase to say is large beneath it, with Again and Got it buttons.">
</p>

- **Phrases in ten groups.** Six kinds of repair, tender words for every day, and three steps for coming back together. [Read every phrase](PHRASES.md).
- **Audio for every phrase**, with each word lighting up as it is said, and a slower pace when you want it.
- **The form that fits.** Ukrainian verbs change with the gender of the speaker or the listener. Say who is speaking and to whom, and the page shows the right one.
- **Our phrase.** Star one phrase as yours. It stays at the top, for the moment when nothing else will come.
- **Practice.** See the meaning, say the phrase out loud, then check. New phrases come five at a time, and each comes back after a longer gap.
- **One screen, and private.** Nothing scrolls and nothing leaves your browser. It also prints, and works without JavaScript.
- **Works with no connection.** After the first visit the page and every clip are kept on the device. Add it to your home screen and it opens like an app.

## Use it

Open **[same-team.github.io](https://same-team.github.io/)** on your phone or computer. There is no account, and nothing you have to install. It also works from a copy: download this repository and open `index.html`.

1. Read the phrases together when things are calm.
2. Star one as yours and practice it until it comes without thinking.
3. In a hard moment, say it.
4. If one of you needs a break, say when you will come back.

## Status

The English is the source. The Ukrainian text was drafted by a machine, and the audio in both languages is generated. No native speaker has checked the Ukrainian text or audio yet, and the page says so.

<!-- languages:start -->

| Language | Phrases and interface | Audio |
|---|---|---|
| Українська | machine draft, not yet reviewed | generated clips, not yet reviewed |
| English | the source text | generated clips, not yet reviewed |

<!-- languages:end -->

## Contribute

The most useful thing you can do is read the phrases in your own language and say which ones a real person would not say. Open `review.html`: it lists every phrase with its audio, takes about ten minutes, and needs no code.

To correct a phrase, add a language or change the page, see [CONTRIBUTING.md](CONTRIBUTING.md). Each language is one file, and the build stops if anything is missing, so a gap is never filled with another language.

```
python3 tools/build.py                # needs only Python 3
cd tests && npm install && npm test   # needs Node and Chrome
```

## Credits

The six groups follow the categories of Dr. John Gottman's Repair Checklist (I Feel, Sorry, Get to Yes, I Need to Calm Down, Stop Action, I Appreciate), some under plainer names. The three steps for coming back together follow atone, attune and attach, from his Trust Revival Method, which was developed for rebuilding trust after a betrayal; here they are used for everyday repair. The phrases are this kit's own. Same Team is not affiliated with or endorsed by The Gottman Institute.

The Ukrainian clips were made with [HolosTTS](https://github.com/patriotyk/HolosTTS) and two voices from the [HolosTTS Ukrainian CC0 Voices](https://huggingface.co/datasets/Morkon/holos-voices-uk-cc0) pack, which its documentation says is derived from recordings donated to Mozilla Common Voice. The two voices are in [`tools/voices/`](tools/voices/). The English clips were made with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) in its own voices (the male one is a blend of two), which are in the same folder; its documentation says the model was trained on permissively licensed and public-domain audio and on audio generated by other speech models, with no cloned voices.

## License

[Creative Commons Attribution 4.0 International](LICENSE). Free to share and adapt, with credit.
