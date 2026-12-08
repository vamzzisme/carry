# carry

AirDrop for AI chats and projects. carry sends a Claude Code or Codex chat, or a whole project with its memory notes,
to a friend, another account or another AI tool. It travels through your own Google Drive, encrypted between paired
friends. There is no carry server and no carry account.

## What this plugin adds
The `/carry` skill. Type `/carry` and Claude walks you through setup, sharing a chat or project, and opening one a friend
sent you. Claude runs the `carry` command for you, so it works where Claude can run commands: Claude Code (terminal, IDE
and the desktop app's Code tab) and Cowork on your computer.

The first time, Claude offers to install carry with `npm install -g @heyvamz/carry`, the open-source package from npm
([source](https://github.com/vamzzisme/carry)). It needs Node 22.15 or newer.

In chat (claude.ai and the Claude desktop and mobile apps) Claude can't run commands, so `/carry` tells you how to add
carry to the desktop app as a connector instead: see [the docs](https://carry-si.vercel.app/docs).

## What it connects to
- **Google Drive**, your own account, with the `drive.file` permission: carry can only see files it created. Shared
  chats are stored there, and nowhere else.
- **npm**, once a day, to check for a new version (turn off with `CARRY_NO_UPDATE_CHECK=1`).
- **GitHub**, once, to download [txcript](https://github.com/skillsynchq/txcript), the open-source tool carry uses to
  convert chats between AI tools. The download is checked against its published checksum.

carry collects nothing and has no telemetry. Before a chat leaves your computer, carry removes common secret shapes
(API keys, tokens, passwords) from it.

## Links
- Website and docs: https://carry-si.vercel.app
- Privacy: https://carry-si.vercel.app/privacy
- License: Apache-2.0
