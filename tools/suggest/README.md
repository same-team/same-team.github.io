# Suggest a phrase

The page is static files and can hold no secret, so this small Cloudflare Worker stands between it and GitHub. The page sends it a suggestion (a feeling someone could not find the words for, in their own language); the Worker opens an issue with it in a private repository, where only the kit's makers read it. It keeps no name, no address and no copy, and its logs say what happened, never what was written.

It takes requests only from the kit's own page, reads only a short message, lets one sender and all senders through a few times a minute, and quietly drops what a form-filling robot sends. `src/index.js` is all of it; `node test.mjs` checks each of those promises without Cloudflare or GitHub.

It reaches GitHub as a GitHub App, which does not expire. For each suggestion it makes a token that lasts an hour and can only write issues in the one repository. `GET /health` says whether a suggestion can get through, and nothing else; the hourly check of the live site (`tools/live_check.py`) asks it, and opens an issue in the site's repository when the answer is no.

## Put it up

You need a Cloudflare account (the free plan is enough) and a private GitHub repository for the suggestions.

1. In this folder: `npm install`, then `npx wrangler login`.
2. In `wrangler.jsonc`, set `GITHUB_REPO` to the private repository and `ALLOWED_ORIGIN` to the address the kit is served from.
3. Make the GitHub App, owned by the same account or organization as that repository. This link fills in the form for the `same-team` organization (change the name in it for another): <https://github.com/organizations/same-team/settings/apps/new?name=Same%20Team%20Suggestions&description=Opens%20an%20issue%20for%20each%20phrase%20suggested%20in%20the%20Same%20Team%20app.&url=https%3A%2F%2Fsame-team.github.io%2F&public=false&issues=write&webhook_active=false>. It needs **Issues: read and write** and nothing else, no webhook, and only this account may install it. Create it.
4. On the App's page: copy its **Client ID** into `GITHUB_APP_ID` in `wrangler.jsonc`; choose **Generate a private key**, which downloads a `.pem` file; then **Install App**, on this account, for **only** the suggestions repository.
5. `npx wrangler secret put GITHUB_APP_KEY < ~/Downloads/<the-app>.<date>.private-key.pem`, then delete the downloaded file. The key is never written anywhere else; if it is lost, generate a new one on the App's page and do this again.
6. `npx wrangler deploy`. It prints the Worker's address. `curl <address>/health` should answer `{"ok":true}`.
7. Put that address in `"suggest"` in `src/kit.json`, run `python3 tools/build.py`, and publish. Until then the page does not offer "Suggest a phrase".

A fine-grained personal access token works in place of the App (leave `GITHUB_APP_ID` empty, `npx wrangler secret put GITHUB_TOKEN`), but it expires, and in an organization it may need an owner's approval first.

## When it stops

The hourly check opens an issue titled "Suggestions cannot reach GitHub". The usual causes, and what to do:

- **The App was removed from the repository**, or the repository was renamed: install it again (step 4), or correct `GITHUB_REPO` and deploy.
- **The App's key was replaced or deleted**: generate a new key and repeat step 5.
- **The Worker is gone**: `npx wrangler deploy` (and the key, step 5).

The issue closes itself once a suggestion can get through.

To take it down, empty `"suggest"` and publish; `npx wrangler delete` removes the Worker.
