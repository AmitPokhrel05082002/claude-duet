# Duet: two Claude accounts at the same time

Duet is a small desktop app for Windows (it also runs on macOS and Linux) that lets you use **two Claude accounts at once** without signing out:

- **Chat in both at the same time.** claude.ai for account A and account B side by side (or stacked, or one at a time). Each pane is its own browser profile, so both accounts stay signed in, and you can run a long task in one while you work in the other.
- **Type once, send to both.** Put the same prompt into both accounts from the top bar, and optionally send it too.
- **Move a chat to the other account.** "Move to B ▸" copies the open conversation into a new chat in the other account, ready for you to send. You can also select text, right-click and choose "Ask B about this".
- **Usage meters.** A 5-hour and a 7-day bar for each account, and a notification when one reaches 90% (you can change the level) so you know when to switch.
- **Claude Code, VS Code and Claude Desktop per account.** Open a terminal with Claude Code signed in as A or B, in any folder, from the tray or the pane header. Both accounts share your settings, skills and chat history, so `claude --resume` shows chats from both: that is how you move a Claude Code session to the other account.
- **Deploy to Vercel in one click.** The **Deploy** button in each pane (also in the ⋯ menu and the tray) publishes a website folder to Vercel. Duet remembers your recent folders and the Vercel project each one is linked to, so redeploying after a change is one click (or Ctrl+Shift+D). Both accounts use the same Vercel login by default; in Settings you can give each account its own.
- **Tray icon.** It stays in the tray, shows both accounts' usage, and can start with Windows.

> Duet is unofficial and not made by Anthropic. Check that your use of more than one account fits the terms of your plans.

## Install (Windows)

**Option 1: run it from source** (you need [Node.js](https://nodejs.org) 20 or newer):

```bash
npm install
```

```bash
npm start
```

**Option 2: build an installer:**

```bash
npm run dist
```

This writes `dist/Duet Setup 0.1.0.exe` (an installer) and a portable `Duet 0.1.0.exe`. `npm run dist:zip` builds a zip you can unpack anywhere. The builds are not code-signed, so Windows SmartScreen may warn you the first time ("More info", then "Run anyway").

## First run

1. Sign in to account A in the left pane and account B in the right pane. Each pane remembers its own login.
2. Optional: rename the accounts and pick colours in Settings (the gear icon, or Ctrl+,).
3. For Claude Code and the usage meters, open each account's **⋯** menu and choose **Sign in to Claude Code…**. A terminal opens; sign in there with that account.
   - By default, account A uses your normal Claude Code login (`~/.claude`), and account B gets its own folder. You can change this in Settings.

## Shortcuts

| Keys | What it does |
|---|---|
| Ctrl+1 / Ctrl+2 | Show only account A / B |
| Ctrl+3 / Ctrl+4 | Side by side / stacked |
| Ctrl+Tab (in a pane) | Jump to the other pane |
| Ctrl+Shift+H | Move this conversation to the other account |
| Ctrl+Shift+O | New chat in this pane |
| Ctrl+Shift+D | Redeploy your last Vercel project |
| Ctrl+= / Ctrl+- / Ctrl+0 | Zoom the pane you're in |
| Ctrl+, | Settings |

## How it works

| Part | How |
|---|---|
| claude.ai panes | Electron `WebContentsView`s, each in its own persistent session (`persist:duet-a`, `persist:duet-b`), so cookies and logins never mix. Links outside claude.ai and sign-in pages open in your normal browser. |
| Claude Code per account | Claude Code's `CLAUDE_CONFIG_DIR`. Account B's folder links `settings.json`, `CLAUDE.md`, `skills`, `commands`, `agents` and `projects` (your chat history) from `~/.claude`. On Windows, folders are linked with junctions, which need no admin rights. Files are copied if Developer Mode is off. |
| VS Code per account | A separate VS Code window with its own data folder, started with that account's `CLAUDE_CONFIG_DIR`. Your extensions are shared. |
| Claude Desktop per account | *Experimental.* A second copy of the app on its own data folder (`--user-data-dir`). Needs the per-user install in `%LOCALAPPDATA%\AnthropicClaude`. Anthropic doesn't document this, so a future version of the app may ignore it. |
| Usage meters | The same usage endpoint Claude Code's `/usage` reads, using the login Claude Code saved for each account. Duet checks every 5 minutes per account and never refreshes or changes tokens. The limits are shared by claude.ai, Desktop and Code, so one meter covers all of them. |
| Deploy to Vercel | Opens a terminal running Vercel's own command-line tool (`vercel deploy --prod`, or a preview deploy if you choose that in Settings). The first time, Vercel asks you to sign in and to set up the project; after that a deploy needs no questions. Duet never sees your Vercel login: the tool keeps it. It uses `vercel` if you installed it; otherwise Duet installs it once into `%APPDATA%\Duet\tools` (needs [Node.js](https://nodejs.org)). With "separate Vercel login for each account" on, each account's login is kept in its own folder (`--global-config`). |
| Moving a chat | Reads the open conversation's text from the page, opens a new chat in the other pane and puts the transcript in the message box. If claude.ai changes its page and this stops finding the box, the text is still copied to your clipboard. |

Settings and pane data are kept in `%APPDATA%\Duet` (tray menu → *Open data folder*).

## Compared with claude-swap

[claude-swap](https://github.com/realiti4/claude-swap) is a strong tool for Claude Code in the terminal: switching accounts, auto-switching near a limit, and dashboards. Duet covers what it doesn't: **claude.ai chats in both accounts at the same time**, moving a chat between accounts, and a Windows tray app. The two work together. If you use claude-swap's `cswap run`, you can point Duet's Claude Code folder for an account at that profile folder.

## Develop

```bash
npm test
```

```bash
npm run icon
```

`npm test` runs the unit tests (usage parsing, settings, chat handoff, profile linking). `npm run icon` regenerates the icons. The code is in `src/`: `main.js` (window, panes, tray), `usage.js`, `launchers.js`, `inject.js` (the scripts run inside claude.ai) and `ui/` (the toolbar).
