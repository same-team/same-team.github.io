"""Record a native speaker's review, as copied from review.html.

    python3 tools/apply_review.py result.json

Every phrase and clip marked as right is added to the pack's "reviewed" lists, and the
ones marked as wrong are printed with the reviewer's note, for a maintainer to act on.
Each entry keeps the text that was approved. If a phrase is changed afterwards the build
stops until the entry is removed, so it is reviewed again; and if "review" had become
"reviewed", set it back to "machine draft".
When everything in a pack is on the lists, its "review" becomes "reviewed". Then run
python3 tools/build.py.
"""
import json
import os
import sys

from stress import clips

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(sys.argv[1], encoding='utf-8') as f:
    result = json.load(f)
path = os.path.join(ROOT, 'lang', '%s.json' % result['language'])
with open(path, encoding='utf-8') as f:
    pack = json.load(f)

forms = {'%s:%s' % (pid, g) if g else pid: v[g] if g else v for pid, v in pack['phrases'].items() for g in (('m', 'f') if isinstance(v, dict) else ('',))}
wanted = clips(pack['phrases'], pack.get('stress', {})) if pack['audio']['kind'] == 'clips' else {}
todo = []
for answers, known, holder, name in ((result.get('text', {}), forms, pack, 'phrase'), (result.get('audio', {}), wanted, pack['audio'], 'clip')):
    done = set(holder.get('reviewed', {}))
    for key, answer in answers.items():
        if key not in known:
            print('skipped %s "%s": the pack has no such %s' % (name, key, name))
        elif name == 'phrase' and answer.get('about') not in (None, known[key]):
            print('skipped phrase "%s": its text has changed since it was reviewed' % key)
        elif answer.get('ok'):
            done.add(key)
        else:
            done.discard(key)
            todo.append('%s %s: %s' % (name, key, answer.get('note') or '(no note)'))
    holder['reviewed'] = {key: known[key] for key in known if key in done}
if pack['review'] == 'machine draft' and set(pack['reviewed']) == set(forms):
    pack['review'] = 'reviewed'
if pack['audio'].get('review') == 'machine draft' and wanted and set(pack['audio']['reviewed']) == set(wanted):
    pack['audio']['review'] = 'reviewed'
with open(path, 'w', encoding='utf-8') as f:
    json.dump(pack, f, ensure_ascii=False, indent=2)
    f.write('\n')
print('%d of %d phrases and %d of %d clips are now marked as reviewed' % (len(pack['reviewed']), len(forms), len(pack['audio'].get('reviewed', [])), len(wanted)))
if todo:
    print('To act on:\n  ' + '\n  '.join(todo))
