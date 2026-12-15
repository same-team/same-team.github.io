#!/usr/bin/env python3
"""Is the published site what the repository holds?

On 2026-12-13 GitHub Pages deployed the site whole, and some hours later began answering every
file but the page with nothing (a 200 and no bytes), while its own build record said all was
well. Nothing in the repository had changed. This compares every published file on the live
site, byte for byte, with the commit Pages last built. When they differ it asks Pages to
rebuild, looks again, and if the site is still wrong opens an issue. When the site is right
again it closes that issue.

It also asks the suggestion service, when the page offers one ("suggest" in src/kit.json),
whether a suggestion can still reach GitHub, and keeps a second issue the same way: a key that
was replaced or an App that was removed would otherwise go unseen, with every reader who
presses Send told it did not send.

Run by .github/workflows/live.yml every hour and after each Pages build. By hand:
    GITHUB_TOKEN=$(gh auth token) python3 tools/live_check.py --dry
--dry only reports: it asks for no rebuild and opens or closes no issue.
--rebuild asks for a rebuild even when the site looks right (to prove the token may).
"""
import calendar
import concurrent.futures
import hashlib
import json
import os
import random
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

REPO = os.environ.get('GITHUB_REPOSITORY', 'same-team/same-team.github.io')
SITE = 'https://same-team.github.io/'
TOKEN = os.environ.get('GITHUB_TOKEN', '')
DRY = '--dry' in sys.argv
REBUILD = '--rebuild' in sys.argv or os.environ.get('REBUILD') == '1'
# Folders that hold the sources, the checks and the tools: published, but no reader asks for them.
UNSERVED = ('src/', 'tests/', 'tools/', 'docs/', 'lang/', '.github/')
TITLE = 'The live site is not serving what the repository holds'
SUGGEST_TITLE = 'Suggestions cannot reach GitHub'


def api(method, route, body=None):
    request = urllib.request.Request('https://api.github.com/' + route, method=method,
                                     data=json.dumps(body).encode() if body is not None else None)
    request.add_header('Accept', 'application/vnd.github+json')
    request.add_header('X-GitHub-Api-Version', '2022-11-28')
    request.add_header('User-Agent', 'same-team-live-check')
    if TOKEN:
        request.add_header('Authorization', 'Bearer ' + TOKEN)
    with urllib.request.urlopen(request, timeout=30) as answer:
        text = answer.read()
        return json.loads(text) if text else None


def published():
    """The commit Pages last built, and the size and git fingerprint of every file a reader may ask for in it."""
    build = api('GET', 'repos/%s/pages/builds/latest' % REPO)
    # LIVE_CHECK_COMMIT compares with another commit instead, to see by hand that a difference is caught.
    tree = api('GET', 'repos/%s/git/trees/%s?recursive=1' % (REPO, os.environ.get('LIVE_CHECK_COMMIT') or build['commit']))
    files = {item['path']: (item['size'], item['sha']) for item in tree['tree']
             if item['type'] == 'blob' and not item['path'].startswith(UNSERVED) and not item['path'].startswith('.')}
    return build, files


def served(name):
    """How many bytes the live site gives for a file, and their git fingerprint (the same bytes give the
    same fingerprint as in the repository), asked for past any cache on the way."""
    url = SITE + urllib.parse.quote(name) + '?live-check=%d' % random.randrange(10 ** 9)
    request = urllib.request.Request(url, headers={'User-Agent': 'same-team-live-check', 'Cache-Control': 'no-cache'})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=30) as answer:
                body = answer.read()
                return (len(body), hashlib.sha1(b'blob %d\0' % len(body) + body).hexdigest())
        except urllib.error.HTTPError as error:
            return 'HTTP %d' % error.code
        except Exception as error:  # a dropped connection is tried again before it counts
            if attempt == 2:
                return type(error).__name__
            time.sleep(2)


def wrong(files, names=None):
    names = sorted(names if names is not None else files)
    with concurrent.futures.ThreadPoolExecutor(12) as pool:
        sizes = dict(zip(names, pool.map(served, names)))
    return {name: (files[name][0], got if isinstance(got, str) else got[0] if got[0] != files[name][0] else '%d different' % got[0])
            for name, got in sizes.items() if got != files[name]}


def settle(files, bad, rounds=3, wait=60):
    """A file just published can take a minute to reach every server, so a difference is looked at again."""
    for _ in range(rounds):
        if not bad:
            break
        print('  %d differ; looking again in %d s' % (len(bad), wait))
        time.sleep(wait)
        bad = wrong(files, bad)
    return bad


def rebuild():
    asked = time.time()
    api('POST', 'repos/%s/pages/builds' % REPO)
    print('asked GitHub Pages to rebuild')
    for _ in range(60):
        time.sleep(15)
        build = api('GET', 'repos/%s/pages/builds/latest' % REPO)
        made = calendar.timegm(time.strptime(build['created_at'], '%Y-%m-%dT%H:%M:%SZ'))
        if made >= asked - 60 and build['status'] in ('built', 'errored'):
            print('the rebuild ended: %s' % build['status'])
            return build
    print('the rebuild had not ended after 15 minutes')
    return None


def suggest_health():
    """Nothing when the page offers no suggestions or they reach GitHub; otherwise what the service answered."""
    try:
        with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'kit.json'), encoding='utf-8') as f:
            address = json.load(f).get('suggest', '')
    except OSError:
        return None
    if not address:
        return None
    request = urllib.request.Request(urllib.parse.urljoin(address, 'health'), headers={'User-Agent': 'same-team-live-check'})
    for attempt in range(3):  # a refusal may be a moment's, so it is asked again before it counts
        try:
            with urllib.request.urlopen(request, timeout=30) as answer:
                return None
        except urllib.error.HTTPError as error:
            said = 'HTTP %d' % error.code
        except Exception as error:
            said = type(error).__name__
        if attempt < 2:
            time.sleep(30)
    return '%s answered %s' % (address, said)


def keep(title, problem, fixed):
    """One open issue for each kind of trouble: opened when it starts, closed when it ends, quiet between."""
    found = api('GET', 'repos/%s/issues?state=open&per_page=100' % REPO) or []
    current = next((i for i in found if i['title'] == title), None)
    if problem and not current:
        api('POST', 'repos/%s/issues' % REPO, {'title': title, 'body': problem})
        print('opened an issue: %s' % title)
    elif not problem and current:
        api('POST', 'repos/%s/issues/%d/comments' % (REPO, current['number']), {'body': fixed})
        api('PATCH', 'repos/%s/issues/%d' % (REPO, current['number']), {'state': 'closed'})
        print('closed the issue: %s' % title)


def report(bad, build):
    lines = ['%s: %s bytes in the repository, %s served' % (name, want, got) for name, (want, got) in sorted(bad.items())]
    return '\n'.join([
        'The hourly check of https://same-team.github.io/ found %d published files that differ from commit %s, '
        'and a rebuild of the site did not put them right.' % (len(bad), build['commit'][:7]),
        '',
        'Phones that already have the kit keep their last whole copy; new visitors and changed clips are affected.',
        'Ask for another build under Settings, Pages, or push any commit. This issue closes itself when the check next finds the site whole.',
        '',
        '```', *lines[:40], *(['… and %d more' % (len(lines) - 40)] if len(lines) > 40 else []), '```',
    ])


def main():
    build, files = published()
    print('Pages built %s (%s); %d files to compare' % (build['commit'][:7], build['status'], len(files)))
    if build['status'] not in ('built',):
        print('a build is %s; the next check will look' % build['status'])
        return 0
    bad = settle(files, wrong(files))
    if REBUILD and not DRY:
        build = rebuild() or build
        bad = settle(files, wrong(files))
    if bad and not DRY:
        build = rebuild() or build
        bad = settle(files, wrong(files))
    for name, (want, got) in sorted(bad.items())[:20]:
        print('  %s: %s bytes in the repository, %s served' % (name, want, got))
    print('%d of %d files differ' % (len(bad), len(files)) if bad else 'all %d files are served as the repository holds them' % len(files))
    said = suggest_health()
    print('suggestions: ' + (said or 'reach GitHub, or are not offered'))
    if DRY:
        print('(dry run: nothing asked, nothing opened or closed)')
        return 1 if bad or said else 0
    keep(TITLE, report(bad, build) if bad else None,
         'The check found all %d files whole again (commit %s).' % (len(files), build['commit'][:7]))
    keep(SUGGEST_TITLE, '\n'.join([
        'The hourly check asked the suggestion service whether a suggestion can reach the suggestions repository, and %s.' % said,
        '',
        'Until this is put right, anyone who presses Send is told it did not send, and their words stay in the field.',
        'Most likely the GitHub App was removed from that repository, its key was replaced, or the Worker was taken down.',
        '`tools/suggest/README.md` says how to put each right. This issue closes itself once suggestions get through.',
    ]) if said else None, 'Suggestions reach GitHub again.')
    return 1 if bad or said else 0


if __name__ == '__main__':
    sys.exit(main())
