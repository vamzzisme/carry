# Mistakes

## Chat name built from a real API key
- When: `carry list` naming chats from the first user prompt (`named()` in carry.js)
- Did: slugged the raw prompt
- Symptom: a chat was named after a real Sarvam key pasted 23 days earlier (`sk-<key>-the-sarvam`); names are shown in the shared folder
- Cause: names come from user content, and Sarvam keys are `sk_…` (underscore), which the `sk-` pattern missed
- Rule: build every visible label from `redact(text)`; when adding a provider, add its key shape to `SECRET_PATTERNS` and to `test.js`

## Names from IDE wrappers
- When: first prompt of Claude Code chats started from VS Code
- Did: stripped only tag brackets, kept inner text
- Symptom: names like `the-user-opened-the-file`
- Cause: the IDE injects `<ide_opened_file>…</ide_opened_file>` as a user text block
- Rule: `cleanPrompt` drops `<ide_*>`, `<system-reminder>`, `<command-*>` blocks with their contents; check names with `carry list` after changes

## Sign-in crashed after Google redirected back
- When: `carry setup --web`, `signIn()` in drive.js, first real Google sign-in
- Did: built the redirect URI from `srv.address().port` after calling `srv.close()`
- Symptom: `TypeError: Cannot read properties of null (reading 'port')`; user had to sign in twice
- Cause: Node's `server.address()` returns null once the server is closed
- Rule: capture the redirect URI once in the `listen` callback and reuse it for the token exchange

## Assumed npm runs install scripts
- When: v0.3.0 published; `install-txcript.js` as `postinstall` was the only way txcript got installed
- Did: relied on postinstall
- Symptom: publish workflow (npm@latest = 12) failed pkgtest; npm 12 warns "install scripts blocked because they are not covered by allowScripts"
- Cause: npm 12 blocks dependency/global install scripts by default
- Rule: never depend on install scripts; fetch on first use (`txcriptPath()`), and run pkgtest with both bundled npm and npm@latest

## Unix command in a cross-platform test
- When: `pairtest.js` `continueSession()` located session files with `execSync('find ...')`
- Did: shelled out to `find`
- Symptom: GitHub Actions windows-latest failed at "Run node pairtest.js"; Linux/macOS passed
- Cause: on Windows `find` is a different program (text search), not Unix find
- Rule: tests and carry code use Node `fs` for file lookups; no shell utilities except `tar`/`git`, which exist on all three runners

## `carry name` took only one word
- When: `node carry.js name so-i-have-a-project carry project`
- Did: read only `args[1]`
- Symptom: renamed to `carry`, then `share carry-project` → "No chat named…"
- Rule: commands taking free text join the remaining args

## Pushed the release tag right after a hand `npm publish`
- When: 0.4.2 release, `git push origin main --tags` seconds after the user's `npm publish` printed `+ @heyvamz/carry@0.4.2`
- Did: assumed npm shows the version immediately
- Symptom: publish.yml "Publish (skipped if this version is already on npm)" failed (`npm view` still said 0.4.1), so no GitHub Release and no carry.mcpb
- Cause: npm takes minutes to list a new version ("Your package is being processed")
- Rule: wait until `curl -s 'https://registry.npmjs.org/@heyvamz%2fcarry'` shows the version as latest, then push the tag (publish.yml now also retries after 120 s). Re-run a failed run from the Actions page; deleting and re-pushing a tag is blocked

## Told the user to append `carry completion zsh` to ~/.zshrc without checking which carry was installed
- When: after releasing 0.4.2, user ran `carry completion zsh >> ~/.zshrc`
- Did: assumed the global `carry` was the published package
- Symptom: `/opt/homebrew/bin/carry` was an old `npm link` (carry@0.2.0 → ~/carry/carry); it didn't know `completion`, printed USAGE to stdout, and 10 `carry …` lines landed in ~/.zshrc
- Cause: unknown commands printed help to stdout with exit 0
- Rule: before any `carry … >> file` instruction, run `carry --version`. Unknown commands now go to stderr with exit 1 (unreleased after 0.4.2)

## Tested a Host-header check with fetch
- When: smoke.js, `carry app` DNS-rebinding check, `fetch(url, { headers: { Host: 'evil.example:<port>' } })`
- Did: assumed Node's fetch sends a custom Host header
- Symptom: `AssertionError: rebinding host 200 !== 403`
- Cause: fetch (undici) drops forbidden headers like Host, so the request went out with the real host
- Rule: test Host (and other forbidden headers) with `http.get`/`http.request`; keep fetch for the rest

## Changed the shape of a config key without migrating every reader
- When: 0.4.0 turned `c.friends` from the `setup --with` email list into the paired-friends object (carry.js).
- Did: left `publish()` falling back to `c.friends` as default emails, and `setup --with` still writing an array into it.
- Symptom: carry app "Anyone with the link" on a never-shared chat failed with `emails is not iterable` (drive.share got the object); `setup --with` would have wiped paired friends and their keys.
- Cause: one key, two meanings; no migration in `load()`.
- Rule: when a config key changes shape, give the old meaning a new key, migrate it in `load()`, and grep every `c.<key>` reader before shipping.

## Publish workflow skipped a version that wasn't on npm
- When: `.github/workflows/publish.yml`, step "Publish (skipped if this version is already on npm)", tag v0.5.2.
- Did: tested "already published" with the exit code of `npm view "@heyvamz/carry@$v" version`.
- Symptom: workflow green, GitHub Release v0.5.2 created, but npm still had 0.5.1 (tarball 404).
- Cause: on CI (npm@latest) the command exited 0 for a missing version (unverified why; locally npm 11 exits 1).
- Rule: compare the printed version (`[ "$(npm view pkg@$v version)" = "$v" ]`), and after every release check the tarball URL, not the workflow colour.

## Config read-modify-write from parallel processes
- When: `carry app` `/api/state` runs several `carry ... --json` commands at once; each `load()`s and `save()`s `~/.carry/config.json` (carry.js).
- Did: `save()` was a plain `writeFileSync` of the whole object, and `load()` returned an empty config on any read or parse error.
- Symptom: smoke.js:208 "share recorded with time" failed once on ubuntu (tag v0.5.3); the share entry was gone from the config.
- Cause: a reader can see a half-written file, fall back to `{}`, and save that over everything (likely; not reproduced on macOS).
- Rule: write config via temp file + rename, treat a parse error as fatal, and write back only the top-level keys this process changed.
