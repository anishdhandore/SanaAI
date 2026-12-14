<p align="center">
  <img src="docs/logo.png" alt="SanaAI" width="104" height="104">
</p>

<h1 align="center">SanaAI</h1>

<p align="center">
  <b>Your own AI job-search assistant.</b><br>
  It finds jobs, scores them against your résumé, tailors your applications,<br>
  and fills in the application forms for you — on your own machine.
</p>

<p align="center">
  <img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-4a3fb0">
  <img alt="Self-hosted with Docker" src="https://img.shields.io/badge/self--hosted-Docker-26215c">
  <img alt="Chrome extension" src="https://img.shields.io/badge/Chrome-extension-f2b544">
  <img alt="Works with Claude" src="https://img.shields.io/badge/AI-Claude%20%7C%20OpenAI%20%7C%20local-7166c6">
  <a href="https://github.com/anishdhandore/SanaAI/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/anishdhandore/SanaAI?style=flat&color=f2b544"></a>
</p>

<p align="center">
  <img src="docs/autofill-demo.gif" alt="From a 94-scored job in SanaAI to a filled Workday-style application: one click on Fill form types the contact details and address, picks the state, drops in the résumé, adds two work-history entries, answers eligibility and education, and has Claude write two answers, then shows a summary of 24 fields filled" width="100%">
</p>
<p align="center"><sub>A demo on a sample application with made-up details.</sub></p>

---

## ✦ What it does

|  |  |
|---|---|
| 🔎 **Finds jobs** | Watches company career pages and job boards (LinkedIn, Indeed, Levels.fyi, Jobright and more), drops duplicates and reposts, and links you to the employer's own posting. |
| 🎯 **Scores them for you** | An AI model reads each posting against your résumé and gives it a score, with a full report of what matches and what's missing when you want it. |
| ✍️ **Tailors your application** | Rewrites your résumé's bullets and keywords for the role, writes a cover letter in your voice, and exports both as PDF or Word. |
| ⚡ **Fills the forms** | The Chrome extension fills Workday, Greenhouse, Lever, Ashby and other applications in one click. More below. |
| 📋 **Tracks everything** | Stages, interviews and notes for every application, Gmail replies matched to the right one, and Telegram alerts for new jobs. |
| 🔒 **Stays yours** | Runs on your own computer. Your résumés, jobs and logins never leave it, except to the AI provider you choose. |

<p align="center">
  <img src="docs/screenshot-light.png" alt="SanaAI's job feed: scored roles on the left, the selected posting on the right" width="100%">
</p>

## ⚡ One-click autofill

Open any job application, click **Fill form**, and SanaAI does the typing, as in the demo at the top:



- **Your résumé file** goes into the upload box, exactly as you made it.
- **Contact details, address and links** from your profile.
- **Work history and education**, adding Workday's entries as it goes — school, degree and field of study included.
- **Skills**: Claude picks the skills from your résumé that fit the role and adds them to Workday's Skills box.
- **Yes/No and multiple-choice questions**, including Ashby's and Workday's buttons, from your saved answers.
- **Everything else**: Claude answers the questions your saved answers don't cover and outlines them in yellow so you can check them.
- **It learns.** Answers you type yourself are saved and used next time.
- **Multi-page applications**: the button resets on every new step, so you fill each page the same way.

It never clicks Submit. You always review and send the application yourself.

<p align="center">
  <img src="docs/screenshot-dark.png" alt="SanaAI in dark mode" width="100%">
</p>

## 🚀 Get started

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) and Google Chrome.

**1. Install and start it**

```bash
git clone https://github.com/anishdhandore/SanaAI.git
cd SanaAI
cp .env.example .env
docker compose up --build -d
```

Open **http://localhost**. The first time, sign in with an empty key, then set one in Settings › System › Advanced.

> Always start SanaAI with `docker compose up --build -d`. Don't use `docker compose pull`: that downloads prebuilt images that aren't SanaAI's.

**2. Connect an AI model**

Use a subscription you already have, or paste an API key into Settings › AI.

| You have | Run once |
|---|---|
| **Claude Pro / Max** | `docker compose run --rm -it claude-runner claude setup-token`, put the printed token in `.env` as `CLAUDE_CODE_OAUTH_TOKEN`, then `docker compose up -d backend` |
| **ChatGPT** | `docker compose run --rm -it codex-runner codex login --device-auth` |
| **Google Antigravity** | `docker compose run --rm -it antigravity-runner agy` |
| **An API key** (Anthropic, OpenAI, OpenRouter, OpenCode Go) | Nothing: paste it in Settings › AI |
| **A local model** (Ollama, LM Studio) | Point Settings › AI at your server |

More detail, including troubleshooting, is in [docs/CLI-RUNNERS.md](docs/CLI-RUNNERS.md).

**3. Add the Chrome extension**

Go to `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the `extension/` folder. Then, in SanaAI, upload the résumé file you send with applications on the **Résumés** page.

**4. Set yourself up**

1. **Résumés** — create your base résumé or import a PDF.
2. **Persona** — import it from your résumé, then fill in the Q&A bank.
3. **Companies** and **Searches** — add the places and roles you're interested in, and run them.

The full walkthrough is in [docs/GETTING-STARTED.md](docs/GETTING-STARTED.md).

## 👥 Using it with friends

One SanaAI can host up to **five people**, each with their own jobs, résumés, applications and settings, behind an optional PIN. Searches are shared, so a job board is only read once.

Each person should sign in with **their own** AI account. This prints the login command for one of them:

```bash
docker compose exec backend python -m backend.scripts.cli_login claude "<their account name>"
```

Or each friend can install their own copy with the steps above.

## 🧩 Features

<details>
<summary><b>Everything SanaAI does</b></summary>

| | |
|---|---|
| **Job sources** | Career pages on Workday, Greenhouse, Lever, Ashby, Oracle, Phenom, SmartRecruiters, Rippling, Amazon, Google, Meta, Uber and any other site; LinkedIn, Indeed, ZipRecruiter and Google Jobs; Levels.fyi, Jobright.ai, freehire.me, Himalayas, Eluta, TrulyRemoteWork, CaribbeanJobs and creative boards; Apify; jobs saved from the extension |
| **One job per posting** | Copies of a posting (another link, another city, a repost) are recognised and grouped |
| **Direct links** | The employer's own posting instead of a job-board copy, and a check that marks closed postings |
| **AI scoring** | Claude, OpenAI, OpenRouter, Ollama, LM Studio, Claude Code, Codex, Antigravity or OpenCode Go; a different model per feature if you like; a quick score or a full report against each of your résumés |
| **Résumés** | Structured base résumés, tailoring per job with a review step, 8 PDF templates (add your own) and Word export, links that tell you when someone opens them |
| **Cover letters** | Written from your résumé and profile, with voice and length presets and 7 templates |
| **Job feed** | Filters, sorting, keyboard shortcuts (press `?`), bulk actions with undo and a preview of each posting |
| **Applications** | Stages, interviews, notes and history, with a funnel and flow chart in Stats and an interview-prep handover for any AI chat |
| **Persona** | Contact details, work authorisation, salary, preferences, résumé content and a Q&A bank that autofill and AI answers draw on |
| **Chrome extension** | One-click autofill, AI answers, LinkedIn capture while you browse, and saving any job from any page |
| **Gmail** | Reads replies to your applications, works out what they mean and updates the application |
| **Telegram** | New-job alerts, a daily digest and health notices |
| **H-1B** | Each company's visa filing record, and phrases that rule out postings |
| **Scheduling** | When searches, email checks, backups and clean-up run, with presets |
| **Accounts** | Up to five people per install, each with their own data and optional PIN |
| **MCP** | Claude Code and other MCP clients can work with your jobs and résumés ([docs/MCP.md](docs/MCP.md)) |
| **Themes** | SanaAI (the default), plus Green Paper, Stone, V1 Style and Windows 98, each in light and dark |

</details>

<details>
<summary><b>Optional integrations</b></summary>

| | In `.env` | In Settings |
|---|---|---|
| **Telegram** | `TELEGRAM_BOT_TOKEN` | Notifications › Link Telegram |
| **Gmail** | `GMAIL_CLIENT_ID` and `GMAIL_CLIENT_SECRET`, with `<your address>/api/gmail/callback` as a redirect URI | Email classification › Connect Gmail |
| **MCP** | Nothing: the server is at `<your address>/api/mcp` | Accounts › API token |

</details>

<details>
<summary><b>How it's built</b></summary>

| | |
|---|---|
| Backend | Python 3.12, FastAPI, SQLAlchemy, APScheduler, Playwright |
| Web app | React 18, Vite, Recharts and a token-based design system ([DESIGN-SYSTEM.md](frontend/src/DESIGN-SYSTEM.md)) |
| Database | PostgreSQL 16 |
| Running it | Docker Compose, Caddy, nginx |
| AI | Anthropic and OpenAI SDKs, Ollama, LM Studio, Claude Code, Codex and Antigravity CLIs |
| Extension | Chrome Manifest V3 |

</details>

## 🔒 Privacy

- **Everything runs on your machine.** The only outside service is the AI provider you connect.
- **No tracking.** SanaAI sends no usage data anywhere.
- **Backups** of your database are saved to `backups/` on a schedule (the last five are kept). They include your settings and API keys, so keep them as private as your `.env` file.

SanaAI is for personal use and isn't affiliated with any job site. Some job sources are off by default, and you're responsible for following the terms of the sites you use. See [LEGAL_DISCLAIMER.md](LEGAL_DISCLAIMER.md).

## 🤝 Contributing

If SanaAI helps your job search, a ⭐ helps other people find it.

Bug reports and ideas are welcome: [open an issue](https://github.com/anishdhandore/SanaAI/issues/new/choose). [CONTRIBUTING.md](CONTRIBUTING.md) explains how the project is laid out and how to run the tests.

## 📄 Licence

[MIT](LICENSE) © 2026 Anish Dhandore

---

<p align="center"><sub>Made by <a href="https://github.com/anishdhandore">Anish Dhandore</a> · Originally built on <a href="https://github.com/vesaias/JobNavigator">JobNavigator</a>.</sub></p>
