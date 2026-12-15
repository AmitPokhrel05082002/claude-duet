<p align="center">
  <img src="docs/images/banner.svg" alt="Duet: two Claude accounts, one window" width="100%">
</p>

<p align="center">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-2f9e94">
  <img alt="Platform: Windows" src="https://img.shields.io/badge/platform-Windows%2010%20%7C%2011-d97757">
  <img alt="Electron 45" src="https://img.shields.io/badge/Electron-45-47848f">
  <img alt="Version 0.1.0" src="https://img.shields.io/badge/version-0.1.0-a39e94">
  <img alt="Unofficial" src="https://img.shields.io/badge/unofficial-not%20made%20by%20Anthropic-555">
</p>

**Duet** is a small desktop app that lets you use **two Claude accounts at the same time**, side by side, without ever signing out. Move a chat to the other account in one click when one runs low, see both accounts' usage at a glance, open Claude Code as either account, and deploy a website to Vercel from the same window.

> Duet is an unofficial, independent project. It is not affiliated with or endorsed by Anthropic. Check that your use of more than one account fits the terms of your plans.

## Contents

- [Features](#features)
- [Install](#install)
- [First run](#first-run)
- [Move a chat to the other account](#move-a-chat-to-the-other-account)
- [Deploy a website to Vercel](#deploy-a-website-to-vercel)
- [Shortcuts](#shortcuts)
- [Settings](#settings)
- [How it works](#how-it-works)
- [Privacy](#privacy)
- [FAQ](#faq)
- [Compared with claude-swap](#compared-with-claude-swap)
- [Develop](#develop)

## Features

<p align="center">
  <img src="docs/images/window.svg" alt="The Duet window: account A and account B side by side, each with a usage meter and buttons, and a box at the top that sends to both" width="100%">
</p>

| | |
|---|---|
| 🪟 **Both accounts at once** | claude.ai for account A and account B side by side, stacked, or one at a time. Each pane is its own browser profile, so both stay signed in. Run a long task in one while you work in the other. |
| ✍️ **Type once, send to both** | The box in the top bar puts the same prompt into both accounts (or only A or B). Optional auto-send presses Send too, so you can compare two answers. |
| ↔️ **Move a chat** | **Move to B ▸** (Ctrl+Shift+H) copies the open conversation into a new chat in the other account, ready to send. Or select text, right-click and choose **Ask B about this**. |
| 📊 **Usage meters** | A 5-hour and a 7-day bar for each account, and a notification at 90% (you choose the level) so you know when to switch. |
| 💻 **Claude Code and VS Code per account** | Open Claude Code signed in as A or B, in any folder. Both accounts share your settings, skills and chat history, so `claude --resume` shows chats from both. |
| 🚀 **Deploy to Vercel** | The **Deploy** button publishes a website folder to Vercel. Redeploy your changes in one click, or with Ctrl+Shift+D. |
| 🔔 **Tray icon** | Duet stays in the tray, shows both accounts' usage, and can start with Windows. |

*The pictures in this README are illustrations of Duet's window, not screenshots, so they show no real chats.*

## Install

Duet is tested on **Windows 10 and 11**. It may run on macOS and Linux, but those aren't tested yet.

### Run it from source

You need [Node.js](https://nodejs.org) 20 or newer and [Git](https://git-scm.com).

```bash
git clone https://github.com/AmitPokhrel05082002/claude-duet.git
cd claude-duet
npm install
npm start
```

If `npm start` says `'electron' is not recognized`, your npm is set not to create command links (`bin-links=false`). Run this once, then `npm start` again:

```bash
npm install --bin-links=true
```

### Build an installer

```bash
npm run dist
```

This writes `dist/Duet Setup 0.1.0.exe` (an installer) and a portable `Duet 0.1.0.exe`. `npm run dist:zip` builds a zip you can unpack anywhere. The builds are not code-signed, so Windows SmartScreen may warn you the first time: click **More info**, then **Run anyway**.

Ready-made installers will be on the [Releases page](https://github.com/AmitPokhrel05082002/claude-duet/releases).

## First run

1. Sign in to account A in the left pane and account B in the right pane. Each pane remembers its own login.
2. Optional: rename the accounts and pick their colours in **Settings** (the ⚙ button, or Ctrl+,).
3. For the usage meters and Claude Code, open each account's **⋯** menu and choose **Sign in to Claude Code…**. A terminal opens; sign in there with that account.
   - By default, account A uses your normal Claude Code login (`~/.claude`), and account B gets its own folder. You can change this in Settings.

## Move a chat to the other account

<p align="center">
  <img src="docs/images/move-chat.svg" alt="Three steps: click Move to B in account A, Duet turns the chat into a transcript, and the transcript waits in account B's message box" width="100%">
</p>

1. In the account that's running low, click **Move to B ▸** in its header, or press **Ctrl+Shift+H**.
2. Duet reads the conversation (your messages and Claude's replies, in order), opens a new chat in the other account and puts the transcript in its message box.
3. Check it and press **Enter**. Claude replies with a one-line summary of where you were, and you carry on.

Very long chats keep their most recent part (up to 80,000 characters). The transcript is also copied to your clipboard, so if claude.ai changes its page and Duet can't find the message box, click it and press **Ctrl+V**.

## Deploy a website to Vercel

<p align="center">
  <img src="docs/images/deploy.svg" alt="Four steps: your website folder, the Deploy menu in Duet, Vercel's tool running in a terminal, and the live site; then Ctrl+Shift+D redeploys" width="100%">
</p>

**First deploy**

1. Click **Deploy** in either pane's header → **Deploy a folder to Vercel…** → choose your website folder.
2. A terminal opens. If you don't have the `vercel` command, Duet installs Vercel's tool once into `%APPDATA%\Duet\tools` (about a minute; needs Node.js).
3. Vercel opens your browser to sign in, then asks a few questions to set up the project. Pressing Enter accepts the defaults.
4. The terminal prints your site's URL.

**Redeploy after a change**

Press **Ctrl+Shift+D**, or click **Deploy** → **Redeploy <your project>**. It goes to the same Vercel project and URL, with no questions. The menu also lists your other recent projects and the Vercel project each one is linked to.

**Vercel accounts**

Both Claude accounts use the same Vercel login by default. To give each account its own, turn on **Settings → Vercel → Use a separate Vercel login for each account**, then use **Deploy → Sign in to Vercel…** once in each account. **Deploy → Sign out of Vercel** signs out.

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
| Ctrl+Shift+I | Developer tools for the pane you're in |
| Ctrl+, | Settings |

## Settings

- **Each account:** name, colour, Claude Code folder, and whether it shares your Claude Code settings, skills and chat history.
- **General:** usage alert level (50–100%), auto-send for "Send to both", keep Duet in the tray when the window is closed, start Duet when you sign in to Windows.
- **Vercel:** a separate Vercel login for each account (off by default), and whether Deploy publishes to **Production** (your live site) or a **Preview** (a test link).

Settings and the panes' data are kept in `%APPDATA%\Duet` (tray menu → **Open data folder**).

## How it works

| Part | How |
|---|---|
| claude.ai panes | Electron `WebContentsView`s, each in its own persistent session (`persist:duet-a`, `persist:duet-b`), so cookies and logins never mix. Links outside claude.ai and sign-in pages open in your normal browser. |
| Moving a chat | Reads the open conversation's text from the page, opens a new chat in the other pane and puts the transcript in the message box. Falls back to the clipboard. |
| Usage meters | The same usage endpoint Claude Code's `/usage` reads, using the login Claude Code saved for each account. Duet checks every 5 minutes per account and never refreshes or changes tokens. The limits are shared by claude.ai, Desktop and Code, so one meter covers all of them. |
| Claude Code per account | Claude Code's `CLAUDE_CONFIG_DIR`. Account B's folder links `settings.json`, `CLAUDE.md`, `skills`, `commands`, `agents` and `projects` (your chat history) from `~/.claude`. On Windows, folders are linked with junctions, which need no admin rights. Files are copied if Developer Mode is off. Opens in Windows Terminal when it's installed, otherwise in a Command Prompt window. |
| VS Code per account | A separate VS Code window with its own data folder, started with that account's `CLAUDE_CONFIG_DIR`. Your extensions are shared. |
| Claude Desktop per account | *Experimental.* A second copy of the app on its own data folder (`--user-data-dir`). Only works with the older per-user install in `%LOCALAPPDATA%\AnthropicClaude`, not the Microsoft Store version. Anthropic doesn't document this, so a future version of the app may ignore it. |
| Deploy to Vercel | Opens a terminal running Vercel's own command-line tool (`vercel deploy --prod`, or a preview deploy). It uses `vercel` if you installed it; otherwise Duet installs it once into `%APPDATA%\Duet\tools` and runs it with Node directly. A separate login per account uses the tool's `--global-config` folder. Redeploy reads the project link Vercel writes in the folder (`.vercel/project.json`). |

## Privacy

- Duet has no server and sends no analytics. Everything stays on your computer.
- You sign in on claude.ai's own page inside each pane; Duet never sees your password.
- The usage meter reads the login Claude Code saved on your computer and sends it only to Anthropic's usage endpoint. It never refreshes or changes it.
- Vercel's own tool handles your Vercel sign-in and keeps the login; Duet never sees it.

## FAQ

**Is this made by Anthropic?**
No. Duet is an independent, unofficial open-source project.

**The usage meter says "Claude Code not signed in".**
Use **⋯ → Sign in to Claude Code…** for that account once.

**"Move to" didn't fill the message box.**
claude.ai may have changed its page. The conversation is on your clipboard: click the other account's message box and press Ctrl+V. Please [open an issue](https://github.com/AmitPokhrel05082002/claude-duet/issues) so the selectors can be updated.

**"Open Claude Desktop" is greyed out.**
Duet only supports the older per-user install of Claude Desktop, not the Microsoft Store version.

**Windows says the app isn't recognised.**
The installer isn't code-signed yet. Click **More info**, then **Run anyway**.

## Compared with claude-swap

[claude-swap](https://github.com/realiti4/claude-swap) is a strong tool for Claude Code in the terminal: switching accounts, auto-switching near a limit, and dashboards. Duet covers what it doesn't: **claude.ai chats in both accounts at the same time**, moving a chat between accounts, and a Windows tray app. The two work together. If you use claude-swap's `cswap run`, you can point Duet's Claude Code folder for an account at that profile folder.

## Develop

```bash
npm test
```

```bash
npm run icon
```

`npm test` runs the unit tests (usage parsing, settings, chat handoff, profile linking, Vercel deploy). `npm run icon` regenerates the icons.

The code is in `src/`:

| File | What it does |
|---|---|
| `main.js` | Window, panes, tray, menus, IPC |
| `usage.js` | Usage meters |
| `launchers.js` | Claude Code, VS Code, Claude Desktop and Vercel launchers, and profile linking |
| `inject.js` | The scripts that run inside claude.ai (message box, send button, reading a conversation) |
| `config.js` | Settings |
| `ui/` | The toolbar and the Settings page |

The README images are SVG files in `docs/images/`.

## License

[MIT](https://opensource.org/licenses/MIT). Claude is a trademark of Anthropic. Duet is not affiliated with or endorsed by Anthropic.
