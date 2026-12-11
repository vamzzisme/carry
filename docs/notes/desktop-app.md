# carry desktop view: plan (2026-12-10, not approved yet)

Goal: one screen that shows a carry user what they shared, to whom and when, what friends sent them (and what came back
UPDATED), who they're paired with, and counts per friend. Today that takes `carry packs`, `carry friends`, `carry inbox`
and Google Drive.

## 1. Data source

**Recommendation: the app is part of carry itself (same package, same code), not a separate program with its own Google client.**
carry signs in with the `drive.file` scope, so only carry's OAuth client sees carry's files. A separate app would see nothing.
Reusing carry's own functions (`load()`, `readInbox()`) is simpler than shelling out to the CLI and parsing text.

What `~/.carry/config.json` already has (checked on this Mac, keys only):

| Want to show | Where it is | Network? |
|---|---|---|
| Chats/projects shared as Drive links | `shared[name]`: `fileId`, `where` (link), `harness`, `count`, `mtime`, `project` | No |
| Sent to a friend, and when | `friends[pair].out.items[]`: `name`, `kind`, `at`, `autoReturn` | No |
| Paired friends, send/receive status | `friends[pair]`: `name`/`label`, has `out`, has `in` | No |
| Count per friend | `out.items.length` per friend | No |
| Borrowed work (to return) | `borrowed`, `borrowedProjects` (`owner`, `at`, `autoReturn`) | No |
| Inbox, UPDATED items, NEW flag | `readInbox()` reads each friend's sealed inbox; `lastInbox` caches the last `carry inbox`; `seen` marks opened | Yes (cached copy without) |

Gaps to fix in carry first (small, also useful for the CLI):
- Link shares don't record **who** (the `--with` emails) or **when** (only the chat's `mtime`). Add `to: [...]` and `at` in `publish()`.
- `out.items` keeps only the latest send per name and kind, so "how many times" isn't recorded. Counts would be "items
  shared", not "sends". Good enough for v1; say so in the UI.
- Old setups have `friends` as an array of emails (first-share recipients), not paired friends. The app must handle both.

Add `--json` to `packs`, `friends`, `inbox` and `list` anyway: cheap, lets the MCP tools and scripts use the same data.

**Security, must have:** config.json holds the friends' AES keys and the Drive token sits next to it. The app sends the page
only a stripped view (names, kinds, times, counts, links), never keys, `inbox`/`file` ids or tokens.

## 2. Shell

| Option | Size | Signing / notarising | Updates | Verdict |
|---|---|---|---|---|
| **`carry app`: local page in the browser** | ~0 (one more file in the package) | None needed | Comes with `carry update` / npm | **Recommended** |
| Tauri | ~5 to 15 MB (unverified) | Apple Developer $99/yr; Windows cert or Azure Trusted Signing (cost unverified); unsigned apps get Gatekeeper and SmartScreen warnings | Own updater plus signed update feed | Later, if people ask for a tray icon |
| Electron | ~100 MB+ (unverified) | Same as Tauri | Same | No |

`carry app`: Node `http` on `127.0.0.1`, random port, random token in the URL, checks the `Host` header (blocks DNS
rebinding), opens the browser with `system.js`, stops when the tab closes or on Ctrl+C. No new dependencies.
Also callable from MCP as a `carry_dashboard` tool that opens it, so Claude Desktop users get it without a terminal.

## 3. Screens

One page, three blocks, carry site style (`docs/DESIGN.md`: Clay `#c2674b`, warm white, Inter, Boska for the title,
IBM Plex Mono for names and counts, light mode only):

1. **Top row of counts:** shared, sent to friends, in inbox (NEW), came back UPDATED.
2. **Friends:** one row each: name, you send ✓/✗, you receive ✓/✗, items sent, items received.
3. **Activity:** one list, newest first, filter chips All / Sent / Received / Updated. Each row: name, chat or project,
   tool, friend or link, when. Inbox rows load after the page (spinner on that block only), so local data shows instantly.

No settings screen, no setup flow (setup stays in `carry setup` and `/carry`).

## 4. First version scope

**Recommendation: read-only, plus two buttons that only copy text:** "Copy open command" (`carry open 3 --to claude_code`)
and "Open in Drive" (link-shared items). No share or open actions from the page in v1: those write files, launch tools and
send to friends, and a web page that can trigger them needs much more care (the token check above, plus confirming each one).
Add real buttons in v2 if people use the page.

## Effort (rough, unverified)
- config gaps + `--json`: half a day with tests
- `carry app` server + page: one to two days
- check at 390px and 1280px, `node verify.js`, release

## Decisions (Vamshi, 2026-12-10)
1. Data: **inside carry**, plus `--json` on packs/friends/inbox/list.
2. Shell: **`carry app`**, a local page in the browser.
3. v1: **with share and open buttons** (not read-only). This changes section 4 as below.
4. Record link-share recipients (`to`) and time (`at`) in config: **yes**.

### What share and open buttons need (because the page can now act)
- Every action is a POST with the session token in a header (not the URL), `Host` checked, `Origin` must equal the page's
  own origin. Blocks other websites and DNS rebinding from triggering a share.
- The server runs the same command functions the CLI runs (no shell strings built from page input). Names, friend and
  tool are checked against the lists the server itself sent (chat names, friend names, `claude_code|codex|claude_app|codex_app|chat`).
- Share asks in the page first: "Send fix-login-bug to Riya? Secrets are redacted." Shows the redaction count after.
- Open shows where it will write (folder) and which tool, then launches it like `carry open` does.
- The server stops after the tab is gone (heartbeat) or 30 min idle, so a forgotten tab isn't an open door.
- Effort goes up to about two to three days for the page plus a test that the token and Origin checks refuse.

Built 2026-12-11 (Vamshi said go): `app.js`, `app.html`, `--json`, `to`/`at` on link shares, checks in smoke.js.
Not done: no `carry_dashboard` MCP tool (an MCP call would block on the server; add one that starts it detached if wanted).
Open from the page is covered by the CLI tests only, not clicked on a real inbox item yet.
