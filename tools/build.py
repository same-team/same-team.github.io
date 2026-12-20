"""Build index.html, review.html, PHRASES.md and the table of languages in README.md from the language packs.

    python3 tools/build.py            write them
    python3 tools/build.py --check    change nothing; fail if any of them is out of date

The page is assembled from:

    src/page.html    the template: the markup
    src/style.css    the styles
    src/boot.js      the few lines that run before first paint
    src/app.js       the script
    src/kit.json     the groups, their order, and which phrases belong to each
    lang/<code>.json one pack per language: its phrases, group names, notes and
                     interface text, all under the same keys as every other pack

To add a language, copy a pack, translate every value, and list its code in
src/kit.json. The build fails if a pack is missing a key, because a gap would
otherwise be filled with another language. Needs only Python 3.
"""
import html
import json
import os
import re
import sys
import unicodedata

from stress import clips

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

UK_LATIN = {'а': 'a', 'б': 'b', 'в': 'v', 'г': 'h', 'ґ': 'g', 'д': 'd', 'е': 'e', 'є': 'ye', 'ж': 'zh', 'з': 'z',
            'и': 'y', 'і': 'i', 'ї': 'yi', 'й': 'y', 'к': 'k', 'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p',
            'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'kh', 'ц': 'ts', 'ч': 'ch', 'ш': 'sh',
            'щ': 'shch', 'ь': '', 'ю': 'yu', 'я': 'ya', "'": '', '’': '', 'ʼ': ''}


UK_VOWELS = 'аеєиіїоуюя'
UK_WORD = re.compile("[а-щьюяєіїґ'’ʼ]+", re.I)


def uk_latin(text, stress):
    """Latin letters for Ukrainian, with an acute accent on the stressed vowel of every word
    of more than one syllable. The stress comes from the pack's "stress" list, where + follows
    the stressed vowel; a word missing from it stops the build."""
    def word(match):
        w, out = match.group(0), []
        low = w.lower()
        syllables = sum(ch in UK_VOWELS for ch in low)
        at = -1
        if syllables > 1:
            if low not in stress:
                fail('lang/uk.json: "stress" has no entry for "%s"' % low)
            at = stress[low].index('+') - 1
        for i, ch in enumerate(w):
            t = UK_LATIN.get(ch.lower())
            if t is None:
                out.append(ch)
                continue
            if ch.lower() == 'г' and i and low[i - 1] == 'з':
                t = 'gh'  # зг is zgh, so that it is not read as ж (zh)
            if t.startswith('y') and out and unicodedata.normalize('NFD', out[-1])[0] in 'yY':
                t = 'i' + t[1:]  # ий is yi and иє is yie: a doubled y cannot be read
            if i == at:
                t = unicodedata.normalize('NFC', t + '\u0301')
            out.append(t.capitalize() if ch != ch.lower() else t)
        return ''.join(out)
    return UK_WORD.sub(word, text)


def uk_pace(text, stress):
    """How long each letter of a spoken line lasts, one digit a letter, so the page can light the
    letters in the rhythm of speech and not at an even pace: 0 nothing, 1 a space, 2 a consonant,
    3 a vowel, 4 a stressed vowel, 5 a comma's pause. It is a model of the rhythm, not a measurement."""
    out = ['0'] * len(text)
    for i, ch in enumerate(text):
        low = ch.lower()
        out[i] = '1' if ch.isspace() else '5' if ch in ',;:' else '3' if low in UK_VOWELS else '0' if low in "ь'’ʼ" or not ch.isalpha() else '2'
    for match in UK_WORD.finditer(text):
        low = match.group(0).lower()
        if sum(ch in UK_VOWELS for ch in low) > 1 and low in stress:
            out[match.start() + stress[low].index('+') - 1] = '4'
    return ''.join(out)


def latin_pace(text):
    """The same for a transliterated line, where the accent marks the stressed vowel."""
    out = []
    for i, ch in enumerate(text):
        base = unicodedata.normalize('NFD', ch.lower())
        nxt = unicodedata.normalize('NFD', text[i + 1].lower())[0] if i + 1 < len(text) else ''
        if ch.isspace():
            out.append('1')
        elif ch in ',;:':
            out.append('5')
        elif not ch.isalpha():
            out.append('0')
        elif len(base) > 1:
            out.append('4')
        elif base in 'aeiou' or (base == 'y' and nxt not in tuple('aeiou')):
            out.append('3')
        else:
            out.append('2')
    return ''.join(out)


TRANSLIT = {'uk': uk_latin}


def read(path):
    with open(os.path.join(ROOT, path), encoding='utf-8') as f:
        return f.read()


def fail(message):
    sys.exit('build: ' + message)


kit = json.loads(read('src/kit.json'))
icons = json.loads(read('src/icons.json'))
codes = kit['languages']
packs = {code: json.loads(read('lang/%s.json' % code)) for code in codes}

# Every pack must answer every key the first pack has, and no others.
def keys(node, prefix=''):
    if isinstance(node, dict) and not ('m' in node and 'f' in node):
        for k, v in node.items():
            yield from keys(v, prefix + k + '.')
    else:
        yield prefix[:-1]

SKIP = ('code', 'name', 'review', 'reviewed', 'region', 'audio', 'translit', 'stress')
first = {k for k in keys(packs[codes[0]]) if k.split('.')[0] not in SKIP}
for code in codes[1:]:
    mine = {k for k in keys(packs[code]) if k.split('.')[0] not in SKIP}
    if mine != first:
        fail('lang/%s.json: missing %s; unexpected %s' % (code, sorted(first - mine), sorted(mine - first)))
for group in kit['groups']:
    for pid in group['phrases']:
        for code in codes:
            if pid not in packs[code]['phrases']:
                fail('lang/%s.json has no phrase "%s"' % (code, pid))
            forms = packs[code]['phrases'][pid]
            if isinstance(forms, dict) and forms.get('agrees') not in ('speaker', 'listener'):
                fail('lang/%s.json: "%s" needs "agrees": "speaker" or "listener"' % (code, pid))

# Every phrase a pack has is used by a group.
used = {pid for group in kit['groups'] for pid in group['phrases']}
for code in codes:
    spare = sorted(set(packs[code]['phrases']) - used)
    if spare:
        fail('lang/%s.json has phrases no group in src/kit.json uses: %s' % (code, ', '.join(spare)))

# A phrase that was taken out names the one that took its place, so a reader's star can follow it.
for old, new in kit.get('replaced', {}).items():
    if old in used:
        fail('src/kit.json: "replaced" names "%s", which is still a phrase' % old)
    if new not in used:
        fail('src/kit.json: "replaced" sends "%s" to "%s", which is not a phrase' % (old, new))


def leaves(node, prefix=''):
    if isinstance(node, dict):
        for k, v in node.items():
            yield from leaves(v, prefix + k + '.')
    elif isinstance(node, str):
        yield prefix[:-1], node


# A line never mixes scripts, and a {placeholder} survives translation.
CYRILLIC, LATIN, HOLE = re.compile('[\u0400-\u04ff]'), re.compile('[A-Za-z\u00c0-\u024f]'), re.compile(r'\{[a-z]+\}')
holes = {}
for code in codes:
    for key, value in leaves(packs[code]):
        if key.split('.')[0] in ('stress', 'region', 'audio', 'reviewed'):
            continue
        if CYRILLIC.search(value) and LATIN.search(HOLE.sub('', value)):
            fail('lang/%s.json: "%s" mixes Cyrillic and Latin letters on one line: %s' % (code, key, value))
        holes.setdefault(key, {})[code] = ' '.join(sorted(HOLE.findall(value))) or 'none'
for key, by_pack in holes.items():
    if len(set(by_pack.values())) > 1:
        fail('"%s" has different placeholders from pack to pack: %s' % (key, ', '.join('%s has %s' % item for item in by_pack.items())))

# Recorded clips: every clip exists and was made from the text and stress the pack has now.
stale = []
for code in codes:
    if packs[code]['audio']['kind'] != 'clips':
        continue
    record_path = 'audio/%s/clips.json' % code
    record = json.loads(read(record_path)) if os.path.exists(os.path.join(ROOT, record_path)) else {}
    for key, pinned in clips(packs[code]['phrases'], packs[code].get('stress', {})).items():
        path = 'audio/%s/%s.mp3' % (code, key)
        if not os.path.exists(os.path.join(ROOT, path)):
            stale.append('%s is missing' % path)
        elif record.get(key) != pinned:
            stale.append('%s was made from "%s", and the pack now has "%s"' % (path, record.get(key, 'an unrecorded text'), pinned))

esc = html.escape


def t(key):
    """Interface text: one span per language; the page shows the reader's own."""
    node = lambda code: packs[code]
    out = []
    for code in codes:
        value = packs[code]
        for part in key.split('.'):
            value = value[part]
        out.append('<span class="t" data-l="%s" lang="%s">%s</span>' % (code, code, esc(value, quote=False)))
    return ''.join(out)


def x(key):
    """A paired line: every language, of which the page shows the one being learned and the reader's own."""
    out = []
    for code in codes:
        value = packs[code]
        for part in key.split('.'):
            value = value[part]
        out.append('<span class="x" data-l="%s" lang="%s">%s</span>' % (code, code, esc(value, quote=False)))
    return ''.join(out)


def forms_of(code, pid):
    """(gender attribute, clip name, text) for each form a phrase has in one language."""
    value = packs[code]['phrases'][pid]
    if isinstance(value, str):
        return [('', pid, value)]
    if value['agrees'] == 'speaker':  # the voice follows the speaker, so one clip name serves both
        return [(' data-speaker="%s"' % g, pid, value[g]) for g in ('f', 'm')]
    return [(' data-listener="%s"' % g, '%s-%s' % (pid, g), value[g]) for g in ('f', 'm')]


def row(pid):
    lines = []
    for code in codes:
        pack = packs[code]
        for attr, clip, text in forms_of(code, pid):
            clip_attr = ' data-clip="%s"' % clip if pack['audio']['kind'] == 'clips' else ''
            if pack.get('stress'):
                clip_attr += ' data-pace="%s"' % uk_pace(text, pack['stress'])
            lines.append('<p class="x ph" data-l="%s" lang="%s"%s%s>%s</p>' % (code, code, attr, clip_attr, esc(text, quote=False)))
            if pack.get('translit'):
                latin = TRANSLIT[pack['translit']](text, pack.get('stress', {}))
                lines.append('<p class="x tr" data-l="%s" lang="%s-Latn"%s data-pace="%s">%s</p>'
                             % (code, code, attr, latin_pace(latin), esc(latin, quote=False)))
    return '        <li data-id="%s"><div>%s</div></li>' % (pid, ''.join(lines))


# Where the page's version goes, until it is known: it is worked out from the finished page.
VERSION = '@@version@@'


def icon(name, where='src/page.html'):
    """A drawing from src/icons.json, as a picture that says nothing aloud: the words beside it do."""
    if name not in icons:
        fail('%s asks for the drawing "%s", which src/icons.json does not have' % (where, name))
    return '<svg viewBox="0 0 24 24" aria-hidden="true">%s</svg>' % icons[name]


def signs_html():
    """Who is speaking and to whom, for the top right of a screen: the sign for the one, an
    arrow, the sign for the other. Each sign is a button of its own, and a press on it turns it
    to the other sign. Both signs are in each button; the styles show the one that fits."""
    def sign(attr, which):
        marks = ''.join('<span %s="%s">%s</span>' % (attr, value, icon(name)) for value, name in (('f', 'woman'), ('m', 'man')))
        return '<button type="button" class="pick sign" data-toggle="%s">%s</button>' % (which, marks)
    return '<span class="signs">' + sign('data-speaker', 'me') + '<span class="to">' + icon('to') + '</span>' + sign('data-listener', 'you') + '</span>'


def corner_html():
    """The top right of the list and of Practice: the reader's language, by its short name (a
    press turns it to the next language), then the signs."""
    return '<button type="button" class="pick lang" data-toggle="ui"><span class="short"></span></button>' + signs_html()


def suggest_to():
    """Where "Suggest a phrase" sends: the address of the small service in tools/suggest, or nothing
    (and then the page does not offer it)."""
    to = kit.get('suggest', '')
    if to and not re.match(r'^https://[a-z0-9.-]+(/[\w./-]*)?$', to):
        fail('src/kit.json: "suggest" is an https address, or empty')
    return to


def hued(group):
    """A group's own hue, where it has one (an angle on the colour wheel): the styles make its tint from it."""
    hue = group.get('hue')
    if hue is None:
        return ''
    if not isinstance(hue, (int, float)) or not 0 <= hue < 360:
        fail('src/kit.json: group "%s": "hue" is an angle from 0 to 360' % group['id'])
    return ' style="--h: %g"' % hue


def nav_html():
    """The first screen: the groups' names, as a list, each a link to its group. The everyday
    groups come first, each with its drawing; then the three steps, under their shared name,
    each with its number; then any group set apart from those ("apart" in src/kit.json, as
    faith is: the others follow Dr. Gottman's work, and it does not), in a list of its own."""
    out = []
    steps = [g for g in kit['groups'] if g.get('step')]
    apart = [g for g in kit['groups'] if g.get('apart')]
    if any(g in steps for g in apart):
        fail('src/kit.json: a group is a step or set apart, not both')
    plain = [g for g in kit['groups'] if not g.get('step') and not g.get('apart')]
    for part in (plain, steps, apart):
        if not part:
            continue
        if part is steps:
            out.append('    <h2 class="label">%s</h2>' % x('part'))
        out.append('    <ul class="apart">' if part is apart else '    <ul>')
        for i, group in enumerate(part):
            if part is steps:
                mark = '<span class="ico num" aria-hidden="true">%d</span>' % (i + 1)
            else:
                mark = '<span class="ico"%s aria-hidden="true">%s</span>' % (hued(group), icon(group.get('icon'), 'src/kit.json: group "%s"' % group['id']))
            out.append('      <li><a href="#%s">%s<span class="name">%s</span></a></li>' % (group['id'], mark, x('groups.%s.title' % group['id'])))
        out.append('    </ul>')
    return '\n'.join(out)


def kit_html():
    out = []
    steps = [g for g in kit['groups'] if g.get('step')]
    for group in kit['groups']:
        gid = group['id']
        step = steps.index(group) + 1 if group in steps else 0
        if step == 1:
            # The three steps' shared name: a heading on the long page without scripts and in print.
            out.append('    <p class="part">%s</p>' % x('part'))
        out.append('    <section class="group" id="%s"%s>' % (gid, hued(group)))
        # A group's screen, as an app lays one out: the way back and the pace across the top,
        # then the group's name, large, and one line on what it is for.
        out.append('      <p class="top"><a class="back" href="#top">%s</a>'
                   '<button type="button" class="chip" data-slow><span>1×</span></button>%s</p>' % (t('ui.groups'), signs_html()))
        # A step says which of the three it is, at the end of the line under its name.
        place = '<small class="step">%d / %d</small>' % (step, len(steps)) if step else ''
        out.append('      <h2>%s%s</h2>' % (x('groups.%s.title' % gid), place))
        if step:
            # What the three steps are for is said under each of them: it is the one line a step's screen has.
            out.append('      <p class="note">%s</p>' % t('part_note'))
        if packs[codes[0]]['groups'][gid].get('note'):
            out.append('      <p class="note">%s</p>' % t('groups.%s.note' % gid))
        if group['phrases']:
            out.append('      <ul>\n%s\n      </ul>' % '\n'.join(row(pid) for pid in group['phrases']))
        if step and step < len(steps):
            nxt = steps[step]['id']
            out.append('      <p class="next"><button type="button" data-go="%s">%s</button></p>' % (nxt, t('groups.%s.next' % nxt)))
        out.append('    </section>')
    # The starred phrases have a screen of their own, laid out as a group's. It is not on the
    # list: the count in the starred phrase's bar opens it, and the script fills it.
    out.append('    <section class="group" id="starred">')
    out.append('      <p class="top"><a class="back" href="#top">%s</a>'
               '<button type="button" class="chip" data-slow><span>1×</span></button>%s</p>' % (t('ui.groups'), signs_html()))
    out.append('      <h2>%s</h2>' % x('starred'))
    out.append('      <ul></ul>')
    out.append('    </section>')
    return '\n'.join(out)


def page():
    template = read('src/page.html')
    # The page is one file when built; its parts are kept apart so each can be read and reviewed alone.
    for name, part in (('boot', 'src/boot.js'), ('style', 'src/style.css'), ('app', 'src/app.js')):
        template = template.replace('{{%s}}' % name, read(part))
    for_script = {code: {'name': p['name'], 'short': p['short'], 'title': p['title'], 'starred': p['starred'], 'audio': p['audio'], 'ui': p['ui']} for code, p in packs.items()}
    fills = {
        'kit': kit_html(),
        'nav': nav_html(),
        'corner': corner_html(),
        'codes': json.dumps(codes),
        'replaced': json.dumps(kit.get('replaced', {})),
        'url': kit['url'],
        'packs': json.dumps(for_script, ensure_ascii=False).replace('</', '<\\/'),
        'lang-css': ', '.join('.js[data-ui="%s"] .t[data-l="%s"]' % (c, c) for c in codes) + ' { display: revert; }',
        'version': VERSION,
        'suggest': suggest_to(),
        'options': ''.join('<option value="%s" lang="%s">%s</option>' % (c, c, esc(packs[c]['name'])) for c in codes),
    }

    def fill(match):
        kind, _, key = match.group(1).partition(':')
        if kind == 't':
            return t(key)
        if kind == 'x':
            return x(key)
        if kind == 'icon':
            return icon(key)
        if match.group(1) in fills:
            return fills[match.group(1)]
        fail('src/page.html uses {{%s}}, which the build does not know' % match.group(1))

    body = re.sub(r'\{\{([a-z\-]+(?::[a-z0-9_.]+)?)\}\}', fill, template)
    note = '<!-- Generated by tools/build.py from src/page.html and lang/*.json. Edit those, not this file. -->\n'
    return body.replace('<head>\n', '<head>\n' + note, 1)


def review():
    """review.html: a work sheet on which a native speaker checks every phrase and every clip."""
    source = next((c for c in codes if packs[c]['review'] == 'source'), codes[0])
    data = {}
    for code in codes:
        pack, groups = packs[code], []
        for group in kit['groups']:
            phrases = []
            for pid in group['phrases']:
                value, forms = pack['phrases'][pid], []
                agrees = value['agrees'] if isinstance(value, dict) else ''
                for g in (('m', 'f') if agrees else ('',)):
                    stem = '%s-%s' % (pid, g) if agrees == 'listener' else pid
                    voices = (('male',) if g == 'm' else ('female',)) if agrees == 'speaker' else ('female', 'male')
                    forms.append({
                        'key': '%s:%s' % (pid, g) if g else pid,
                        'who': '%s_%s' % (agrees, g) if agrees else '',
                        'text': value[g] if agrees else value,
                        'clips': [{'voice': v, 'key': '%s/%s' % (v, stem)} for v in voices] if pack['audio']['kind'] == 'clips' else [],
                    })
                means = packs[source]['phrases'][pid]
                phrases.append({'forms': forms, 'means': '' if code == source else means if isinstance(means, str) else means['m']})
            groups.append({'title': pack['groups'][group['id']]['title'], 'phrases': phrases})
        data[code] = {'name': pack['name'], 'brand': pack['title'], 'ui': pack['review_sheet'], 'groups': groups}
    note = '<!-- Generated by tools/build.py from src/review.html and lang/*.json. Edit those, not this file. -->\n'
    page = read('src/review.html').replace('{{review-data}}', json.dumps(data, ensure_ascii=False).replace('</', '<\\/'))
    # A shared link to the sheet speaks the language the sheet opens in by default: the first.
    first = packs[codes[0]]
    for key, value in (('review-title', '%s \u00b7 %s' % (first['review_sheet']['title'], first['title'])), ('review-intro', first['review_sheet']['intro']),
                       ('review-locale', {'uk': 'uk_UA', 'en': 'en_US'}.get(codes[0], codes[0])), ('url', kit['url'])):
        page = page.replace('{{%s}}' % key, html.escape(value, quote=True))
    return page.replace('<head>\n', '<head>\n' + note, 1)


def checked(pack, code):
    """How much of a pack a native speaker has checked: (phrases done, of, clips done, of)."""
    forms = {'%s:%s' % (pid, g) if g else pid: v[g] if g else v for pid, v in pack['phrases'].items() for g in (('m', 'f') if isinstance(v, dict) else ('',))}
    wanted = clips(pack['phrases'], pack.get('stress', {})) if pack['audio']['kind'] == 'clips' else {}
    # A review is of particular words: each entry keeps the text it approved, and stops counting when the text moves on.
    for name, have, known in (('reviewed', pack.get('reviewed', {}), forms), ('audio.reviewed', pack['audio'].get('reviewed', {}), wanted)):
        if not isinstance(have, dict):
            fail('lang/%s.json: "%s" is a map from each reviewed item to the text that was reviewed' % (code, name))
        extra = sorted(set(have) - set(known))
        if extra:
            fail('lang/%s.json: "%s" lists what the pack does not have: %s' % (code, name, ', '.join(extra)))
        moved = sorted(key for key in have if have[key] != known[key])
        if moved:
            fail('lang/%s.json: changed since a native speaker reviewed it; remove from "%s" so it is reviewed again: %s' % (code, name, ', '.join(moved)))
    return len(pack.get('reviewed', {})), len(forms), len(pack['audio'].get('reviewed', {})), len(wanted)


def phrases_md():
    """PHRASES.md: every phrase in every language, for reading without the page."""
    def para(key):
        lines = []
        for code in codes:
            value = packs[code]
            for part in key.split('.'):
                value = value[part]
            lines.append(value)
        return '  \n'.join(lines)

    def phrase(pid):
        lines = []
        for i, code in enumerate(codes):
            texts = [text for _, _, text in reversed(forms_of(code, pid))]  # masculine first
            joined = ' / '.join(texts)
            lines.append('**%s**' % joined if i == 0 else joined)
            if packs[code].get('translit'):
                lines.append('*%s*' % ' / '.join(TRANSLIT[packs[code]['translit']](text, packs[code].get('stress', {})) for text in texts))
        return '  \n'.join(lines)

    def heading(level, key, prefix=''):
        return '%s %s%s' % ('#' * level, prefix, '<br>'.join(para(key).split('  \n')))

    out, steps = [], [g for g in kit['groups'] if g.get('step')]
    for group in kit['groups']:
        gid = group['id']
        step = steps.index(group) + 1 if group in steps else 0
        if step == 1:
            out += [heading(2, 'part'), para('part_note')]
        # A group set apart is a part of its own, not one more of the steps above it.
        out.append(heading(2 if group.get('apart') else 3, 'groups.%s.title' % gid, '%d. ' % step if step else ''))
        if packs[codes[0]]['groups'][gid].get('note'):
            out.append(para('groups.%s.note' % gid))
        out += [phrase(pid) for pid in group['phrases']]
    top = [
        '<!-- Generated by tools/build.py from lang/*.json. Edit those, not this file. -->',
        '# ' + '<br>'.join(packs[code]['ui']['phrases'] for code in codes),
        'Every phrase in the kit, in %s. Each language is on its own line, and the transliteration marks the stressed vowel. '
        'Where a phrase changes with the gender of the speaker or the listener, the masculine form is first. '
        'To hear them, open [index.html](index.html).' % ', '.join(packs[code]['name'] for code in codes),
    ]
    return '\n\n'.join(top + out) + '\n'


def readme():
    """The table of languages in README.md: what each pack says about itself."""
    text = read('README.md')
    REVIEW = {'source': 'the source text', 'machine draft': 'machine draft, not yet reviewed', 'reviewed': 'reviewed by a native speaker'}
    rows = ['| Language | Phrases and interface | Audio |', '|---|---|---|']
    for code in codes:
        pack = packs[code]
        if pack['review'] not in REVIEW:
            fail('lang/%s.json: "review" must be one of %s' % (code, ', '.join(REVIEW)))
        said, of, heard, clip_count = checked(pack, code)
        words = REVIEW[pack['review']]
        if pack['review'] == 'machine draft' and said:
            words = 'machine draft; a native speaker has checked %d of %d phrases' % (said, of)
        audio = pack['audio']
        if audio['kind'] == 'clips':
            if audio.get('review') not in ('machine draft', 'reviewed'):
                fail('lang/%s.json: "audio" needs "review": "machine draft" or "reviewed"' % code)
            lead, number = audio.get('lead'), lambda v: isinstance(v, (int, float)) and not isinstance(v, bool) and 0 <= v < 2
            if not (isinstance(lead, dict) and number(lead.get('female')) and number(lead.get('male')) and number(audio.get('tail'))):
                fail('lang/%s.json: "audio" needs "lead": {"female": seconds, "male": seconds} and "tail": seconds, '
                     'the silence before and after the words of a clip; tools/generate_audio.py prints them' % code)
            sound = 'generated clips, ' + ('reviewed by a native speaker' if audio['review'] == 'reviewed'
                                           else 'a native speaker has checked %d of %d' % (heard, clip_count) if heard else 'not yet reviewed')
        else:
            sound = 'device voice'
        rows.append('| %s | %s | %s |' % (pack['name'], words, sound))
    start, end = '<!-- languages:start -->', '<!-- languages:end -->'
    if start not in text or end not in text:
        fail('README.md needs the markers %s and %s' % (start, end))
    return text[:text.index(start) + len(start)] + '\n\n' + '\n'.join(rows) + '\n\n' + text[text.index(end):]


outputs = {'index.html': page(), 'review.html': review(), 'PHRASES.md': phrases_md(), 'README.md': readme()}


def shared(name, doc):
    """A link to a page is shown, where it is shared, by its tags: a title, a line, and a picture at
    the kit's own address whose size is the one the tags give."""
    tags = dict(re.findall(r'<meta (?:property|name)="((?:og|twitter):[a-z:]+)" content="([^"]*)"', doc))
    for tag in ('og:title', 'og:description', 'og:url', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt', 'twitter:card'):
        if not tags.get(tag):
            fail('%s: no %s, so a shared link to it shows less than it should' % (name, tag))
    if not tags['og:image'].startswith(kit['url']) or not tags['og:url'].startswith(kit['url']):
        fail('%s: og:image and og:url must be full addresses on %s' % (name, kit['url']))
    picture = os.path.join(ROOT, tags['og:image'][len(kit['url']):].split('?')[0])
    with open(picture, 'rb') as f:
        head = f.read(24)
    size = (int.from_bytes(head[16:20], 'big'), int.from_bytes(head[20:24], 'big')) if head[:8] == b'\x89PNG\r\n\x1a\n' else None
    if size != (int(tags['og:image:width']), int(tags['og:image:height'])):
        fail('%s: %s is %s, not the %sx%s its tags say' % (name, os.path.relpath(picture, ROOT), size, tags['og:image:width'], tags['og:image:height']))


for name in ('index.html', 'review.html'):
    shared(name, outputs[name])


def worker():
    """sw.js: the list of what to keep on the device, and a version that changes when any of it does."""
    import hashlib
    kept = ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png', 'manifest.webmanifest']
    for folder, _, names in sorted(os.walk(os.path.join(ROOT, 'audio'))):
        kept += [os.path.relpath(os.path.join(folder, n), ROOT).replace(os.sep, '/') for n in sorted(names) if n.endswith('.mp3')]
    mark = hashlib.sha256()
    for name in ('index.html', 'review.html'):
        mark.update(outputs[name].encode('utf-8'))
    for name in kept:
        if not os.path.exists(os.path.join(ROOT, name)):
            fail('%s is missing; the page keeps it for use without a connection' % name)
        with open(os.path.join(ROOT, name), 'rb') as f:
            mark.update(f.read())
    # The keeper itself is part of the version: a phone replaces what it kept only when sw.js changes.
    mark.update(read('src/sw.js').encode('utf-8'))
    # The version is worked out from everything the page is made of, so it changes when any of
    # it does and at no other time. The page shows it under Settings as a number (digits read
    # the same in every language), and asks version.txt whether it is still the one published.
    number = '%08d' % (int(mark.hexdigest()[:12], 16) % 10 ** 8)
    version = number[:4] + '.' + number[4:]
    outputs['index.html'] = outputs['index.html'].replace(VERSION, version)
    outputs['version.txt'] = version + '\n'
    # Each file with its size, so the keeper can tell a file that arrived whole from one that did not.
    files = {'./': len(outputs['index.html'].encode('utf-8'))}
    files.update((name, len(outputs[name].encode('utf-8'))) for name in ('index.html', 'review.html'))
    files.update((name, os.path.getsize(os.path.join(ROOT, name))) for name in kept)
    return read('src/sw.js').replace('{{version}}', mark.hexdigest()[:12]).replace('{{files}}', json.dumps(files, indent=1))


outputs['sw.js'] = worker()
version = outputs['version.txt'].strip()
# A text change can be written before its clip is remade, so stale audio stops only the check.
audio_note = 'audio out of date (remake with tools/generate_audio.py):\n  ' + '\n  '.join(stale) if stale else ''
if '--check' in sys.argv:
    old = [name for name, text in outputs.items() if not os.path.exists(os.path.join(ROOT, name)) or read(name) != text]
    if old:
        fail('out of date: %s. Run python3 tools/build.py' % ', '.join(old))
    if stale:
        fail(audio_note)
    print('up to date (version %s)' % version)
else:
    if stale:
        print('build: ' + audio_note, file=sys.stderr)
    for name, text in outputs.items():
        with open(os.path.join(ROOT, name), 'w', encoding='utf-8') as f:
            f.write(text)
    print('built index.html, review.html, PHRASES.md and README.md for %s (version %s)' % (', '.join(codes), version))
