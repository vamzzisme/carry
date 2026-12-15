# carry app v2: plan (2026-12-15, decisions taken)

Asked by Vamshi: clickable share links that open in a new tab, links to the site, docs, privacy and terms, opening a chat in
ChatGPT and Codex, friend pairing in the browser, hover help on sections, a clearer way to tell projects and chats apart
and share them, and a layout that follows his reference dashboard (sidebar, stat cards, project cards, chat list, pair
panel, quick actions). Also: is the website up to date?

## What the reference design has, and what carry can honestly show

carry has no server. Anything "live" has to come from files in the user's own Drive or folder, read when the page loads.

| Reference element | carry v2 | Notes |
|---|---|---|
| Sidebar: Home, Projects, Chats, Pairing, Templates, Settings | Home, Projects, Chats, Friends, Inbox, History, plus Help links at the bottom | Templates dropped: carry has no templates. Settings = who you are, where packs go (Drive web / synced folder), version, update hint |
| Greeting + search | "Good evening, Vamshi" from `c.user`; one search box over chats, projects, friends | Search runs in the page over data it already has |
| 4 stat cards | Chats and projects, Friends, New in inbox, Last activity | Each card links to its section |
| Project cards | Name, folder (`~/...`), number of chats, Claude memory notes, last active, tools used (Claude Code / Codex badges), Shared badge, Share button | From `projectIndex()` (what `carry projects` prints), needs `--json` |
| Chat list with chips (All, Recent, Shared, Archived) | Chips: All, Shared, Received, Updated. Each row: tool badge, name, project it belongs to, last change, share state | "Archived" dropped: carry doesn't archive |
| Dark "Pair. Build. Together." card | "Pair with a friend" card that starts pairing in the browser | See Pairing below |
| Active Pair panel with avatars, "You're live with" | Friends panel: each friend, can send / can receive, items sent, last thing they sent you and when | **"Live" or "online" can't be true** without a server. Show "last sent you something 2h ago" instead. Avatars: initials, no photos |
| Terminal panel | **Not built.** A local page that runs shell commands is a remote-code risk if the token ever leaks. Instead every action shows the matching `carry ...` command with a Copy button | Keeps the page a viewer plus a few checked actions |
| Quick actions | Share a chat, Share a project, Pair a friend, Open inbox | |
| Templates row | Dropped | |

## Features

1. **Clickable links.** Share results and the Activity list turn Drive links into `<a target="_blank" rel="noopener">`.
   Only `https://drive.google.com/...` and `https://docs.google.com/...` become links; anything else stays text.
2. **Site links.** Footer and sidebar: carry site, Docs, Privacy, Terms, GitHub, version. All open in a new tab.
3. **Projects and chats you can tell apart.**
   - Projects page: cards (above). Click one: its chats, newest first, with checkboxes ("the first 5 are shared by
     default", like the CLI), related chats, then Share project.
   - Chats page: one list, each row has the tool badge (Claude Code orange, Codex dark), the project name as a chip, and a
     state: Shared to N, Received from X, Updated by X.
   - Share dialog says up front what is being sent: "Chat: auth-bug (Claude Code, project carry, 312 messages)" or
     "Project: carry (5 chats, 4 memory notes, CLAUDE.md)".
4. **Open a received chat where you want it.** The Open dialog lists every target with what will happen:
   | Target | How | Verified? |
   |---|---|---|
   | Claude Code (terminal) | already works (`--to claude_code`) | yes |
   | Claude app, Code tab | already works (`claude://resume?session=`) | yes |
   | Codex CLI | already works (`--to codex`) | CI only, Codex CLI not installed here |
   | Codex app | already works (`codex://threads/<id>`) | link format checked earlier; open not clicked from the page |
   | **ChatGPT app** (new button) | On this Mac `/Applications/ChatGPT.app` is bundle `com.openai.codex` and registers `codex://` (checked 2026-12-15). So carry writes a real Codex session and opens `codex://threads/<id>`: the chat opens **in the ChatGPT desktop app with full history**. Same path as `codex_app`, shown as "ChatGPT app". The page shows it only if the app is found (macOS: `/Applications/ChatGPT.app`; Windows: detection unverified) | Opening from the page not clicked yet |
   | **ChatGPT / claude.ai on the web** (fallback) | No import. carry copies the handoff plus a "continue from here" prompt and opens chatgpt.com or claude.ai in a new tab; user pastes | `?q=` prefill not used (unverified, URL length) |
   | Download | handoff.md and transcript.md as files from the page | |
5. **Pairing in the browser.** Two buttons, same code as `carry friend add`:
   - "Invite a friend": type their name or email, the page shows the pairing code with Copy and "Send by email" (opens a
     `mailto:` draft, nothing sent by carry).
   - "I got a code": paste it, carry pairs and shows the reply code to send back.
   The code is a secret: shown only on this local page, never logged.
6. **Inbox per friend.** Inbox page grouped by friend (their own section), NEW and UPDATED marks, Open and Return buttons.
   "Return to them" for borrowed chats and projects (`carry return`), which the page doesn't have today.
7. **History.** A timeline: shared X to Y, received X from Y, opened X in Codex, returned X. Needs a small change in carry:
   append `{at, what, name, who, to}` to `c.history` on share, send, open and return (cap 200). Before this, carry keeps
   only the latest send per item.
8. **Smart sharing.** On a chat that was shared: "Changed since you shared it (40 new messages). Send again?" From the chat's
   `mtime` vs the share's `at`. Also on the Projects page: "3 chats changed since you shared this project".
9. **Help icons.** A small (?) on Inbox, Friends, Pairing, Share, Open, Smart sharing and Redaction. Hover or focus shows
   one or two lines (for example "Secrets like API keys are replaced with [REDACTED] before anything leaves this
   computer"). Works with keyboard focus too, not hover only.

## Design

Follow the reference layout, in carry's own style: Clay `#c2674b`, ink/paper, Boska headings, Inter text, IBM Plex Mono for
commands, light and dark. Sidebar collapses to a top bar under 768 px. One file still (`app.html`), no framework, no build.

## Changes outside the page

- carry.js: `projects --json`, `c.history`, `friend add` and `return` callable from the app (they already exist as
  commands; app.js runs them as child processes like today).
- app.js: routes `/api/projects`, `/api/pair` (invite, accept), `/api/return`, `/api/handoff` (download), `/api/history`.
  Same rules as now: token header, Host and Origin checks, names checked against what the server listed itself.
- smoke.js: pairing through the page (A invites, B accepts), return, a project share, link escaping.

## Website (checked 2026-12-15)

Only `site/docs.html` mentions `carry app` (one table row). The home page and README intro say nothing about it.
Plan: a short section on the home page with a screenshot of v2, a "carry app" part in docs.html with the screens, and
release notes. Do this once v2 is built, so the screenshot is the real one.

## Decisions (Vamshi, 2026-12-15)

- Friends panel shows last activity and send/receive state, no "live" dot.
- No terminal: commands shown with Copy buttons.
- ChatGPT: open in the desktop app when installed (above), clipboard + web as fallback.
- Ship everything as one 0.5.0 release after the website update.

## Not doing

Live presence, in-browser terminal, templates, avatars from Google, a desktop wrapper (Tauri). Each would need a server, a
security exception or features carry doesn't have.

## Order

1. Links (1, 2) and help icons (9): small, ship first.
2. Layout to the reference design, projects and chats pages (3).
3. Open in ChatGPT / claude.ai and downloads (4).
4. Pairing and Return in the browser (5, 6).
5. History and smart sharing (7, 8).
6. Website section with the real screenshot, release 0.5.0.
