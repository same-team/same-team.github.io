#!/usr/bin/env python3
"""Is the published site what the repository holds?

On 2026-12-13 GitHub Pages deployed the site whole, and some hours later began answering every
file but the page with nothing (a 200 and no bytes), while its own build record said all was
well. Nothing in the repository had changed. This compares every published file on the live
site, byte for byte, with the commit Pages last built. When they differ it asks Pages to
rebuild, looks again, and if the site is still wrong opens an issue. When the site is right
again it closes that issue.

Run by .github/workflows/live.yml every hour and after each Pages build. By hand:
    GITHUB_TOKEN=$(gh auth token) python3 tools/live_check.py --dry
--dry only reports: it asks for no rebuild and opens no issue.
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


def issue():
    found = api('GET', 'repos/%s/issues?state=open&per_page=100' % REPO) or []
    return next((i for i in found if i['title'] == TITLE), None)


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
    if DRY:
        print('%d of %d files differ (dry run: nothing asked, nothing opened)' % (len(bad), len(files)))
        return 1 if bad else 0
    open_issue = issue()
    if bad:
        if open_issue:
            api('POST', 'repos/%s/issues/%d/comments' % (REPO, open_issue['number']), {'body': report(bad, build)})
        else:
            api('POST', 'repos/%s/issues' % REPO, {'title': TITLE, 'body': report(bad, build)})
        print('%d of %d files differ after a rebuild; an issue says so' % (len(bad), len(files)))
        return 1
    if open_issue:
        api('POST', 'repos/%s/issues/%d/comments' % (REPO, open_issue['number']),
            {'body': 'The check found all %d files whole again (commit %s).' % (len(files), build['commit'][:7])})
        api('PATCH', 'repos/%s/issues/%d' % (REPO, open_issue['number']), {'state': 'closed'})
    print('all %d files are served as the repository holds them' % len(files))
    return 0


if __name__ == '__main__':
    sys.exit(main())
