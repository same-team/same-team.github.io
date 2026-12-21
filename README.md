# Same Team<br>Одна команда

Words for making peace, for couples who speak different languages.

**[Open Same Team](https://same-team.github.io/)**

[![Check](https://github.com/same-team/same-team.github.io/actions/workflows/check.yml/badge.svg)](https://github.com/same-team/same-team.github.io/actions/workflows/check.yml) [![License: CC BY 4.0](https://img.shields.io/badge/license-CC%20BY%204.0-7a2e14.svg)](LICENSE)

<p align="center">
  <img src="docs/images/phone-groups.png" width="250" alt="On a phone: in the top right, the reader’s language and two signs for who is speaking to whom; then the kit’s name and the groups as a list, each with a small drawing in its own colour and its name in both languages. The three steps for coming back together are numbered, under their own name, and faith follows in a list of its own. At the foot, the couple’s starred phrase with a play button, over two tabs: Phrases and Practice.">
  <img src="docs/images/phone-group.png" width="250" alt="On a phone: the group “Let’s pause”, with a Back button, the pace and the two signs across the top, its name set large, one line on what it is for, and a pad for each of its phrases. One pad wears a ring while its phrase plays, and the words said so far are tinted and underlined.">
  <img src="docs/images/phone-practice.png" width="250" alt="On a phone: a practice card. The English meaning is at the top and the Ukrainian phrase to say is large in the middle, with Again and Got it buttons at the foot.">
</p>

Same Team is a language tool: a short list of phrases for making peace that a couple agrees on ahead of time, so that when it is hard to think, both already know what to say. Each partner sees the phrases in the language they are learning, with the meaning in their own. It comes in Ukrainian and English, and works in both directions.

When people are flooded or stressed, recall drops, and many bilingual speakers fall back to their first language. Having the words ready in that language means no one has to translate their feelings in a hard moment.

## What is in it

- **Eleven groups, seven to nine phrases in each.** Six kinds of repair, tender words for every day, three steps for coming back together, and, set apart from those, words of faith: enough in each to choose from, as from a menu. The first screen is the list of groups and nothing else, each everyday group with a drawing and a colour of its own to find it by; a press on one opens it. [Read every phrase](PHRASES.md).
- **Every phrase is a pad.** Press it and the phone says it, with each word marked as it is said. One button slows the pace to 0.75× and back.
- **The form that fits.** Ukrainian verbs change with the gender of the speaker or the listener. Two signs in the top right say who is speaking and to whom; a press on one turns it, and the page shows the right words. The language beside them turns the same way.
- **Starred phrases.** Star the phrases you reach for. The first stays at the foot of every screen, under your thumb, for the moment when nothing else will come. The rest are one press away, and each sits first in its own group. Stars are kept on the device, for whoever uses it.
- **Practice.** See the meaning, say the phrase out loud, then check. New phrases come five at a time, and each comes back after a longer gap.
- **Made for a phone, and private.** It works like an app there, and is the same screens on a computer with more room. Nothing leaves your browser unless you choose to send a suggestion. It also prints, and works without JavaScript.
- **Works with no connection, and keeps itself up to date.** After the first visit the page and every clip are kept on the device. Add it to your home screen and it opens like an app. When a new version is published, the app picks it up the next time it comes to the front; About shows which version you have.
- **Made to be read by everyone.** Text is at least 7:1 against what is behind it, every control is at least 44px to press, nothing disappears on a timer, and it works with keys. Little on it moves, and with the device's setting for less motion on (the one for motion sickness) nothing moves at all. It is built to WCAG 2.2 at level AAA, and checked by machine where a machine can check; see [what has and has not been verified](CONTRIBUTING.md#accessibility).

## Use it

Open **[same-team.github.io](https://same-team.github.io/)** on your phone or computer. There is no account, and nothing you have to install. It also works from a copy: download this repository and open `index.html`.

1. Read the phrases together when things are calm.
2. Star one as yours and practice it until it comes without thinking.
3. In a hard moment, say it.
4. If one of you needs a break, say when you will come back.

## Status

The English is the source. The Ukrainian text was drafted by a machine and then read by a native speaker; the table counts any phrases added since that have not been read yet. The audio in both languages is generated, and no native speaker has checked the clips yet.

<!-- languages:start -->

| Language | Phrases and interface | Audio |
|---|---|---|
| Українська | machine draft; a native speaker has checked 34 of 90 phrases | generated clips, not yet reviewed |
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

The six groups follow the categories of Dr. John Gottman's Repair Checklist (I Feel, Sorry, Get to Yes, I Need to Calm Down, Stop Action, I Appreciate), some under plainer names. The three steps for coming back together follow atone, attune and attach, from his Trust Revival Method, which was developed for rebuilding trust after a betrayal; here they are used for everyday repair. The phrases, and the groups of tender words and of faith, are this kit's own. Same Team is not affiliated with or endorsed by The Gottman Institute.

The Ukrainian clips were made with [HolosTTS](https://github.com/patriotyk/HolosTTS) and two voices from the [HolosTTS Ukrainian CC0 Voices](https://huggingface.co/datasets/Morkon/holos-voices-uk-cc0) pack, which its documentation says is derived from recordings donated to Mozilla Common Voice. The two voices are in [`tools/voices/`](tools/voices/). The English clips were made with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) in its own voices (the male one is a blend of two), which are in the same folder; its documentation says the model was trained on permissively licensed and public-domain audio and on audio generated by other speech models, with no cloned voices.

## License

[Creative Commons Attribution 4.0 International](LICENSE). Free to share and adapt, with credit.
