"""Stress marks, shared by the build and the audio generator.

A pack's "stress" list gives every word of more than one syllable with + after its
stressed vowel. pin() writes those marks into a line of text. The audio generator
speaks the pinned text, and audio/<code>/clips.json records it for every clip, so the
build can tell when a phrase or its stress has changed since its clip was made.
"""
import re

WORD = re.compile(r"[^\W\d_]+")


def pin(text, stress):
    def word(match):
        w = match.group(0)
        marked = stress.get(w.lower(), w)
        return marked.capitalize() if w[0].isupper() else marked
    return WORD.sub(word, text)


def clips(phrases, stress):
    """{"<voice>/<clip name>": pinned text} for every clip the phrases need."""
    out = {}
    for voice in ("female", "male"):
        for pid, phrase in phrases.items():
            if isinstance(phrase, str):
                out["%s/%s" % (voice, pid)] = pin(phrase, stress)
            elif phrase["agrees"] == "speaker":  # the voice follows the speaker
                out["%s/%s" % (voice, pid)] = pin(phrase[voice[0]], stress)
            else:  # each voice says both forms
                for form in ("m", "f"):
                    out["%s/%s-%s" % (voice, pid, form)] = pin(phrase[form], stress)
    return out
