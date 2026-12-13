# Suggest a phrase

The page is static files and can hold no secret, so this small Cloudflare Worker stands between it and GitHub. The page sends it a suggestion (a feeling someone could not find the words for, in their own language); the Worker opens an issue with it in a private repository, where only the kit's makers read it. It keeps no name, no address and no copy, and its logs say what happened, never what was written.

It takes requests only from the kit's own page, reads only a short message, lets one sender and all senders through a few times a minute, and quietly drops what a form-filling robot sends. `src/index.js` is all of it; `node test.mjs` checks each of those promises without Cloudflare or GitHub.

## Put it up

You need a Cloudflare account (the free plan is enough) and a private GitHub repository for the suggestions.

1. In this folder: `npm install`, then `npx wrangler login`.
2. In `wrangler.jsonc`, set `GITHUB_REPO` to the private repository and `ALLOWED_ORIGIN` to the address the kit is served from.
3. On GitHub, make a fine-grained personal access token for that one repository, with **Issues: read and write** and nothing else. Then `npx wrangler secret put GITHUB_TOKEN` and paste it when asked. It is never written to a file.
4. `npx wrangler deploy`. It prints the Worker's address.
5. Put that address in `"suggest"` in `src/kit.json`, run `python3 tools/build.py`, and publish. Until then the page does not offer "Suggest a phrase".

To take it down, empty `"suggest"` and publish; `npx wrangler delete` removes the Worker.
