# Offlearn

**An offline-first study workspace and CBT platform for university engineering students with little or no internet.**

Built for the Kwara AI Summit 2.0 AI Hackathon (Ilorin, 18-19 December 2026). Track: Work (tools that help people learn skills). Individual entry by Oladimeji Faith.

> We are not competing with ChatGPT. We serve the students ChatGPT cannot reach.

**Live demo:** [\[CONFIRM: add Vercel link\]](https://off-learn-live.vercel.app/)

---

## The problem

Many students in Kwara and across Nigeria study with weak signal, power cuts, or no money for data. Cloud study tools and AI tutors assume a constant connection. Large model downloads cost data too.

## The idea

A student goes online once to activate Offlearn. After that they can study, practise and track progress with no connection, and only go online again to sync or to ask the AI a new question.

Design line: **AI explains, code verifies, the device remembers.**

## Honest status: offline-first, not fully offline yet

- **Works with no internet:** notes and uploaded files, timed CBT practice and marking, mistake retry queue, streaks and points, study plan, saved answers, and drafting questions into an outbox.
- **Needs internet:** new AI explanations, syncing leaderboards and classrooms, and delivering outbox questions.
- **Demo AI:** the live AI runs through a cloud API (OpenRouter), because a laptop cannot run a good local model fast enough for a live demo. Ollama with Qwen 2.5 is used for local testing.
- **Planned, not built:** downloadable AI models matched to each student's phone, so the AI also works with no signal.

Saved answers are labelled **saved**. Live AI answers are labelled **live**. Anything not checked is labelled **unchecked**.

## Features

| Area | What it does | Status |
| --- | --- | --- |
| Home and metrics (`/dashboard`) | Streak banner, KPI cards (streak, average CBT score, XP, study time), topic analytics and mastery chart | [CONFIRM] |
| Study materials (`/dashboard/courses`) | View uploaded documents and notes, AI explanation button, starter practice banks, short-answer drills | [CONFIRM] |
| Timed CBT and codes (`/dashboard/cbt`) | Countdown timer, AI-assisted CBT from your own materials, manual builder, share by code or URL, import | [CONFIRM] |
| Exam planner (`/dashboard/plan`) | Exam countdown, focus sessions, mistake retry queue, leaderboard | [CONFIRM] |
| Streaks, rooms and ranks (`/dashboard/badges`) | Daily streaks, milestones, weekly rewards, study classrooms | [CONFIRM] |
| Visual step explainer (`/dashboard/board`) | Step-by-step breakdown grounded in your notes and documents | [CONFIRM] |
| Uploads, notes and codes (`/dashboard/sources`) | Course-tagged uploads, offline notes, search and unreviewed filter, class pack codes | [CONFIRM] |
| Class questions (`/dashboard/outbox`) | Questions queued offline, then sent when online | Simulated with `BroadcastChannel`. A real backend is planned |
| Account and plans | Local profile and plan selection | [CONFIRM: demo only?] |

## What makes it different

- **Your own material:** many offline learning platforms deliver a fixed library of lessons. Offlearn starts from the student's own notes and past questions.
- **A study agent, not a content library:** practice from your own materials, weak-topic detection, and a study plan tied to the exam date.
- **Closed-loop mistake queue:** missed CBT questions feed a retry queue, so students fix weak concepts instead of repeating static banks.
- **Verified AI:** plain code checks AI answers against the stored answer or recomputes the number. A failed answer is not shown. [CONFIRM: built, or move to Planned]
- **Share codes:** CBTs and class packs spread between classmates by short code or link.
- **Local-first sync:** `BroadcastChannel` for fast multi-tab updates, and optional Supabase sync when online. [CONFIRM]

Why code verifies the AI: in our own test (17 December 2026), a small local model (Qwen 2.5 0.5B) answered a 3-step circuit problem with full confidence and got 0.923 A. The correct total current is 2 A.

## Business model (proposed, to be validated)

| Who | Proposed price | Notes |
| --- | --- | --- |
| Students | Core offline study is free | Live AI explanations are the connected extra, capped per student (about 20 a semester) |
| Class packs | NGN 500 per student per semester, or free | Seat-limited code |
| Sponsors and schools | NGN 800 per student per semester | Funds access and weekly rewards |
| Departments of 50 or more | NGN 700 per student per semester | Bulk rate |

Planned: sponsor-funded weekly data-bundle prizes for each class's top three. Prices are hypotheses, not final.

## Built with

| Layer | Tools |
| --- | --- |
| AI assistant used to build | Gemini [CONFIRM: add other tools if used] |
| Front end | React, JavaScript, Vite, React Router, `lucide-react` |
| Offline storage | IndexedDB (documents), localStorage (stats, drafts), service worker for offline loading [CONFIRM] |
| Live AI (demo) | OpenRouter, called through a server function |
| Local AI (testing) | Ollama with Qwen 2.5 0.5B |
| Sync | `BroadcastChannel`, Supabase (optional) [CONFIRM] |
| Hosting | Vercel |

### How the AI assistant was directed and checked

[CONFIRM and edit. Suggested points:]
- Each feature was built in small steps, and each change was tested in the browser straight away.
- Bugs and missing features were reported back with screenshots (for example items missing from Courses, delete not persisting, a Vite build error, a missing Ask AI button).
- Whole-file replacements were requested where partial snippets caused merge errors.
- The AI's own claims were not trusted: the local model test showed wrong answers, so answer checking was moved into plain code.
- Scope and design decisions (offline-first wording, Gemma on-device as roadmap, no reuse of the pre-hackathon sketch) were made by the builder.

## Getting started

Requirements: Node.js [CONFIRM: version].

```bash
npm install
npm run dev
```

Production check, including offline mode:

```bash
npm run build
npm run preview
```

Then open DevTools, set the network to Offline, and hard-reload a deep route (for example `/dashboard/courses`).

### Environment variables

Copy `.env.example` to `.env` and fill it in. Never commit `.env`.

```
OPENROUTER_API_KEY=        # server only, never in the browser
VITE_SUPABASE_URL=         # [CONFIRM: only if Supabase sync is used]
VITE_SUPABASE_ANON_KEY=    # [CONFIRM]
```

The OpenRouter key must live in a server function (for example `/api/...`), not in front-end code.

### Local AI with Ollama (optional)

```bash
ollama pull qwen2.5:0.5b
ollama run qwen2.5:0.5b
```

Ollama serves at `http://localhost:11434`. If the browser app cannot reach it, allow the app's origin with the `OLLAMA_ORIGINS` environment variable.

## Data and privacy

All demo data is test or sample data. No personal details are in the demo, the code or the repository. Class reps upload materials with the lecturer's permission.

## Roadmap

- **Next:** past-question insights, tutorial packs, sharing class packs by WhatsApp or Bluetooth, a real backend for the class Q&A outbox, seat-limited class codes with device binding.
- **Later:** downloadable on-device AI models matched to each student's phone, and sponsor-funded weekly data-bundle rewards.

## Limits we state openly

- The AI needs internet today.
- Seat limits stop casual code sharing but cannot stop someone copying files already on a phone.
- Prices, rewards and cost estimates are proposals, not final.

## Author

Oladimeji Isaac. Kwara AI Summit 2.0 AI Hackathon, individual entry.