# Duet: context for building the website

This file describes **Duet**, a desktop app, so that a website can be built for it. It covers what the app does, how to install and use it, how its Vercel deploy feature works, and how to publish the website itself on Vercel. Everything here matches the app as of version 0.1.0 (December 2026).

---

## 1. Key facts

| | |
|---|---|
| Name | **Duet** (the repository is called `claude-duet`) |
| One line | Use two Claude accounts at the same time, side by side, without signing out. |
| What it is | A free, open-source desktop app (Electron) |
| Version | 0.1.0 |
| License | MIT |
| Platforms | Windows 10/11 (tested on Windows 11). macOS and Linux are not tested yet. |
| Source code | https://github.com/AmitPokhrel05082002/claude-duet |
| Downloads | https://github.com/AmitPokhrel05082002/claude-duet/releases |
| Status | Working and tested on Windows 11 with the real claude.ai (December 2026). **No installer has been uploaded yet**: until there is one on the Releases page, people install it from source (section 4, option 2). |
| Made by | An independent developer. **Duet is unofficial and is not made by, affiliated with or endorsed by Anthropic.** |

---

## 2. The problem it solves

People who have two Claude accounts (for example a personal and a work account, or two plans) have to sign out and back in to switch, or juggle browser profiles. When one account reaches its usage limit in the middle of a task, moving the conversation to the other account means copying it by hand. Claude Code, VS Code and Claude Desktop each also only know one account at a time.

Duet puts both accounts in one window, keeps both signed in, shows how much of each account's limit is used, and moves a conversation to the other account in one click.

---

## 3. Features

### Chat in both accounts at the same time
- claude.ai for account A and account B in one window: **side by side**, **stacked**, or **one at a time**.
- Each pane is its own separate browser profile, so both accounts stay signed in and their logins never mix.
- Run a long task in one account while you work in the other.
- Each pane has a coloured header with the account's name, a usage meter, and buttons: Back, New chat, Chats, Move to ▸, Code, Deploy, ⋯ (more), and a button to show only this account.

### Type once, send to both
- A box in the top bar puts the same prompt into both accounts' message boxes (or only A, or only B).
- Optional auto-send (Settings) also presses Send in both, so you can compare two answers.

### Move a chat to the other account
- **Move to B ▸** (or Ctrl+Shift+H) reads the open conversation, opens a new chat in the other account and puts the whole transcript in its message box, ready for you to check and send.
- Very long chats keep their most recent part (up to 80,000 characters), because that is what the next reply builds on.
- If claude.ai ever changes its page and the message box isn't found, the transcript is copied to the clipboard instead.
- Select text in a reply, right-click and choose **Ask B about this** to send just that part to the other account.

### Usage meters and alerts
- A 5-hour bar and a 7-day bar for each account, the same limits shown by Claude Code's `/usage`. Hover for the exact percentage and when it resets.
- A notification when an account reaches 90% (you can change the level). Click it to switch to the other account.
- The limits are shared by claude.ai, Claude Desktop and Claude Code, so one meter covers everything you do with that account.
- Checks every 5 minutes per account. Duet only reads the login Claude Code already saved; it never refreshes or changes tokens.

### Claude Code, VS Code and Claude Desktop per account
- Open a terminal with **Claude Code** signed in as A or B, in any folder, from the pane header, the ⋯ menu or the tray. Recent folders are one click.
- Both accounts share your Claude Code settings, CLAUDE.md, skills, commands, agents and chat history. So `claude --resume` shows conversations from both accounts: that is how you move a Claude Code session to the other account.
- Open **VS Code** as either account (a separate window, sharing your extensions).
- **Claude Desktop** per account is experimental and only works with the older per-user install, not the Microsoft Store version.

### Deploy a website to Vercel in one click
- A **Deploy** button in each pane (also in the ⋯ menu and the tray) publishes a website folder to Vercel.
- **Redeploy** your changes to the same Vercel project in one click, or with Ctrl+Shift+D. The menu shows which Vercel project each folder is linked to.
- Both accounts use the same Vercel login by default; Settings can give each account its own.
- Choose whether Deploy publishes to **Production** (your live site) or a **Preview** (a test link).
- See section 6 for details.

### Tray icon
- Duet stays in the Windows tray (system tray). The tray menu shows both accounts' usage and has every launcher.
- Optional: start Duet when you sign in to Windows.

---

## 4. How to install

### Option 1: Windows installer (once it is on the Releases page)
1. Download `Duet Setup 0.1.0.exe` from the Releases page: https://github.com/AmitPokhrel05082002/claude-duet/releases
2. Run it. The installer is not code-signed yet, so Windows SmartScreen may warn you the first time: click **More info**, then **Run anyway**.
3. There is also a portable `Duet 0.1.0.exe` that runs without installing.

### Option 2: run from source
Needs [Node.js](https://nodejs.org) 20 or newer and [Git](https://git-scm.com).

```bash
git clone https://github.com/AmitPokhrel05082002/claude-duet.git
cd claude-duet
npm install
npm start
```

If `npm start` says `'electron' is not recognized`, your npm is set not to create command links. Run `npm install --bin-links=true` once.

To build the installer yourself: `npm run dist` (writes it to the `dist` folder).

---

## 5. How to use

### First run
1. Sign in to account A in the left pane and account B in the right pane. Each pane remembers its own login.
2. Optional: rename the accounts and pick their colours in **Settings** (the gear icon, or Ctrl+,).
3. For the usage meters and Claude Code, open each account's **⋯** menu and choose **Sign in to Claude Code…**. A terminal opens; sign in there with that account.
   - Account A uses your normal Claude Code login (`~/.claude`) by default. Account B gets its own folder. You can change both in Settings.

### Everyday use
- **Switch layouts** with the buttons in the top bar, or Ctrl+1 to Ctrl+4.
- **Send one prompt to both**: type in the top bar box and click **Both** (or A or B).
- **Out of usage in A?** Click **Move to B ▸** in A's header, check the text in B, press Enter.
- **Code in a project as B**: click **Code** in B's header and pick the folder.
- **Publish a website**: click **Deploy** and pick the folder.
- **Publish your changes**: press **Ctrl+Shift+D** to redeploy the last website to the same Vercel project.

### Keyboard shortcuts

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

### Settings
- Each account: name, colour, Claude Code folder, and whether it shares your Claude Code settings and history.
- General: usage alert level (50–100%), auto-send for "Send to both", keep running in the tray when the window is closed, start with Windows.
- Vercel: a separate Vercel login for each account (off by default), and Production or Preview for the Deploy button.

Settings and the panes' data are kept in `%APPDATA%\Duet` (tray menu → **Open data folder**).

---

## 6. The Deploy to Vercel feature

### What it does
Click **Deploy**, pick a website folder, and Duet opens a terminal that runs Vercel's own command-line tool (`vercel deploy --prod`, or a preview deploy). When it finishes, the terminal shows the site's URL.

### First deploy
1. Click **Deploy** in either pane's header → **Deploy a folder to Vercel…** → choose the folder.
2. If you don't have the `vercel` command installed, Duet installs Vercel's tool once into `%APPDATA%\Duet\tools` (about a minute; needs Node.js).
3. Vercel opens your browser to sign in (free account at vercel.com).
4. Vercel asks a few questions to set up the project (name, settings). Pressing Enter accepts the defaults.
5. The terminal prints the live URL.

### Redeploy (sync your changes)
After you change your site, send the changes to the same Vercel project:
- Press **Ctrl+Shift+D**, or
- Click **Deploy** → **Redeploy <your project>** at the top of the menu.

No questions: Vercel remembers which project the folder belongs to (in the folder's `.vercel` folder). The menu also lists your other recent projects with the Vercel project each one is linked to, so any of them is one click. If a folder was moved or deleted, Duet removes it from the list and tells you.

### Accounts
- **Default:** both Claude accounts deploy with the same Vercel login (the one the `vercel` command uses on this computer).
- **Separate:** Settings → Vercel → "Use a separate Vercel login for each account". Then use Deploy → **Sign in to Vercel…** once in each account. Each login is kept in its own folder.
- **Sign out:** Deploy → Sign out of Vercel.

### Privacy
Duet never sees or stores your Vercel password or token. Vercel's own tool handles the sign-in and keeps the login.

---

## 7. How it works (for a "How it works" or FAQ section)

| Part | How |
|---|---|
| claude.ai panes | Two Electron views, each in its own persistent browser session, so cookies and logins never mix. Links outside claude.ai and sign-in pages open in your normal browser. |
| Moving a chat | Reads the open conversation's text from the page, opens a new chat in the other pane and puts the transcript in its message box. Falls back to the clipboard. |
| Usage meters | The same usage endpoint Claude Code's `/usage` reads, using the login Claude Code saved for each account. Read-only: tokens are never refreshed or changed. |
| Claude Code per account | Claude Code's `CLAUDE_CONFIG_DIR`. Account B's folder links your settings, skills, commands, agents and chat history from `~/.claude` (junctions on Windows, which need no admin rights). |
| VS Code per account | A separate VS Code window with its own data folder, started with that account's Claude Code folder. Extensions are shared. |
| Vercel deploy | Vercel's own command-line tool in a terminal. A separate login per account uses the tool's `--global-config` folder. |

Technology: Electron 45, plain JavaScript, no framework. Unit tests: `npm test`.

---

## 8. FAQ

**Is this made by Anthropic?**
No. Duet is an independent, unofficial open-source project. It is not affiliated with or endorsed by Anthropic.

**Is it allowed to use two Claude accounts?**
Check that your use fits the terms of your plans. Duet only shows the accounts you sign in to; it doesn't create accounts or get around limits.

**Does Duet see my passwords?**
No. You sign in on claude.ai's own page inside each pane. The usage meter reads the login Claude Code saved on your computer and sends it only to Anthropic's usage endpoint. The Vercel login is handled by Vercel's own tool.

**Where is my data?**
On your computer only, in `%APPDATA%\Duet`. Duet has no server and sends no analytics.

**Windows says the app isn't recognised.**
The installer isn't code-signed yet. Click **More info**, then **Run anyway**.

**The usage meter says "Claude Code not signed in".**
Use ⋯ → **Sign in to Claude Code…** for that account once.

**"Move to" didn't fill the message box.**
claude.ai may have changed its page. The conversation is on your clipboard: click the other account's message box and press Ctrl+V.

**Does it work on Mac or Linux?**
It starts there, but it has only been tested on Windows so far.

**How is this different from claude-swap?**
[claude-swap](https://github.com/realiti4/claude-swap) is a strong tool for switching Claude Code accounts in the terminal. Duet adds claude.ai chats in both accounts at once, moving a chat between accounts, and a Windows tray app. They work together.

---

## 9. Honest limits (show these on the site, for example in the FAQ)
- Unofficial: if claude.ai changes its page, "Move to" and "Send to both" may need an update (they fall back to the clipboard).
- The usage meter uses the endpoint Claude Code's `/usage` reads, which Anthropic doesn't document for other apps, so it may change.
- Claude Desktop per account is experimental and doesn't work with the Microsoft Store version.
- Tested on Windows 11 only. The installer isn't code-signed yet.

---

## 9b. What's new (for a changelog or "What's new" section)

**0.1.0 (December 2026)**
- Two Claude accounts side by side, stacked or one at a time, both signed in.
- Send one prompt to both accounts; optional auto-send.
- Move a conversation to the other account in one click (Ctrl+Shift+H); "Ask B about this" for selected text.
- 5-hour and 7-day usage meters for each account, with an alert at 90%.
- Claude Code and VS Code as either account, sharing your settings, skills and history.
- One-click deploy of a website folder to Vercel, and one-click redeploy (Ctrl+Shift+D) to the same project. Shared or separate Vercel login per account; production or preview.
- Tray icon with both accounts' usage; optional start with Windows.
- Tested on Windows 11 with the real claude.ai: Windows Terminal, VS Code and folder linking all work, including folders with spaces in their names.

---

## 10. Rules for the website (brand and legal)
- Say clearly, near the top and in the footer: **"Duet is an unofficial, independent project. It is not affiliated with or endorsed by Anthropic. Claude is a trademark of Anthropic."**
- **Don't use Anthropic's or Claude's logos, icons or brand artwork**, and don't copy claude.ai's look. Use Duet's own icon (`assets/icon.png` in the repository) or new artwork.
- Call the product **Duet**. Mentioning Claude to describe what it works with is fine ("for Claude", "use two Claude accounts"), but don't present it as a Claude or Anthropic product, and don't use words like "official".
- Screenshots: take them yourself, and blur or crop out chat content, email addresses and account names.
- Don't promise more than the app does (see section 9).

---

## 11. Suggested website

### Pages / sections (a single page is enough)
1. **Hero:** "Two Claude accounts. One window." Subtitle: "Duet keeps both accounts signed in side by side, moves a chat to the other account in one click, and shows how much of each limit you've used." Buttons: **Download for Windows** (Releases page) and **View on GitHub**. Until an installer is on the Releases page, make the first button **Get started** and link it to the install section instead. Small line under the buttons: "Free and open source · Unofficial".
2. **Screenshot** of the side-by-side window.
3. **Features:** six cards: Side by side · Send to both · Move a chat · Usage meters · Claude Code per account · One-click Vercel deploy and redeploy.
4. **How it works:** three steps: Sign in to both accounts → Work in both at once → Move to the other account when one runs low.
5. **Shortcuts** table.
6. **Install:** installer steps and the run-from-source commands.
7. **FAQ** (section 8) including the limits (section 9).
8. **Footer:** GitHub link, MIT License, the unofficial/trademark notice.

### Look
Duet's own colours, taken from the app:
- Background: `#1f1e1d` (dark), panels `#262624`
- Account A colour: `#d97757` (warm orange)
- Account B colour: `#2f9e94` (teal)

Use the two account colours together to show "two accounts": for example two overlapping shapes, or a split hero image.

### Tech
A static site is enough: plain HTML and CSS, or a framework such as Next.js or Astro. No server or database is needed.

---

## 12. How to deploy the website to Vercel

### Option A: with Duet's own Deploy button (simplest)
1. Put the website in its own folder (for example `duet-website`, with `index.html` in it, or a Next.js/Astro project).
2. In Duet, click **Deploy** → **Deploy a folder to Vercel…** → pick that folder.
3. The first time: sign in to Vercel in the browser, then press Enter to accept the project defaults.
4. The terminal prints the URL (for example `https://duet-website.vercel.app`).
5. To update the site later: edit the files, then press **Ctrl+Shift+D** in Duet (or **Deploy** → **Redeploy duet-website**). It goes to the same Vercel project and URL, with no questions.

### Option B: from GitHub (updates automatically on every push)
1. Push the website to a GitHub repository (it can be a `website` folder inside `claude-duet`, or a new repository).
2. Go to https://vercel.com/new and sign in with GitHub.
3. Import the repository. If the site is in a subfolder, set **Root Directory** to that folder (for example `website`).
4. Click **Deploy**. Every push to GitHub then updates the site.

### Option C: from the command line
```bash
cd duet-website
npx vercel        # preview deploy, asks to sign in and set up the first time
npx vercel --prod # publish to the live URL
```

### After deploying
- Add your own domain in the Vercel dashboard (Project → Settings → Domains), if you have one.
- Add the website link to the GitHub repository's "About" box and to the README.
