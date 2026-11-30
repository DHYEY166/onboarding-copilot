# Demo script (60 seconds, saved mode)

Live: https://onboarding-copilot-dvdesai06-5890s-projects.vercel.app
Repo: https://github.com/DHYEY166/onboarding-copilot

Event tools used: **eve** (agent + approval), **AI Gateway** (Claude Opus 5.5, Haiku fallback), **Vercel Sandbox** (isolated transform). All deployed on Vercel (Next.js). Not used: Workflow, Board, deepsec.

The app is a 3-screen wizard (Discovery → Integration → Dashboard). Keep every "Use saved result" box ticked (default). The step bar at the top is clickable if you need to jump back.

| Time | Click | Say |
|---|---|---|
| 0:00 | (Screen 1 open) | "I'm a forward deployed engineer. My job is getting a customer from a messy call to a working demo. I built this on three of tonight's tools: eve, AI Gateway and Vercel Sandbox." |
| 0:07 | **Find gaps** | "Step 1 is one structured call to Claude Opus through **AI Gateway**. It pulls out requirements, risks and the questions I should ask, and every item cites the transcript." |
| 0:15 | Point at the violet **never stated** card and the red **contradiction** card | "They want on-time performance but never gave us a promised delivery date, and 'all pounds' contradicts 'Calgary enters kilos'." |
| 0:21 | **Continue to Integration →**, then **Propose mapping** | "Step 2 is an **eve** agent. It profiles their messy export with its own tools and proposes a column mapping." |
| 0:29 | Point at the orange flagged rows and the locked **Apply** button | "Code flags anything uncertain, and eve's approval step pauses the agent until I decide. It can't touch the data on its own." |
| 0:36 | Type **0.73** in the CAD→USD box, click **Approve** on the rest, then **Apply mapping** | "I make the judgment calls. Then the transform runs as real code inside a **Vercel Sandbox**, an isolated machine, not the AI guessing row by row." |
| 0:45 | Point at the **Ran in Vercel Sandbox** badge, the counts and the green **✓ valid** rows | "36 rows are clean and 14 fail validation, and it tells me exactly why." |
| 0:51 | **Continue to Dashboard →**, then **Build dashboard** | "And the customer gets a dashboard in their own words, all deployed on Vercel." |
| 0:57 | — | "AI does the grunt work. The human does the judgment." |

Backup: if anything live fails, tick "Use saved result" on that step and click its button again.
Extra: Step 1 has a **Load example…** dropdown with six other industries (live AI) and accepts pasted or uploaded transcripts; Step 2 accepts an uploaded CSV/JSON (runs the eve agent live).

# Evals and tests (if asked)

- Live Step 1 eval on all 7 transcripts: **28/28 checks, 7/7 transcripts** (finds the planted contradiction and never-stated requirement, valid schema, citations point at real lines). `npm run eval`.
- 9 unit + integration tests and GitHub Actions CI on every push. Every live call shows a trace strip (model, time, tokens, fallback).

# What I built

**Customer Onboarding Copilot** turns a customer discovery call and a messy data export into a working demo, with a human approving every uncertain call. Step 1 uses a single structured-output call through **Vercel AI Gateway** (Claude Opus, falling back to Haiku) to extract requirements, contradictions, never-stated requirements and risks, each citing transcript lines. Step 2 is an **eve** agent with two tools: it profiles the data and proposes a column mapping, then eve's approval policy pauses `apply_mapping` until a person approves the flagged mappings. Code, not the model, decides what gets flagged, and the transform runs as real code with zod validation inside a **Vercel Sandbox**. Step 3 shows a dashboard in the customer's own terms. Built with **Next.js on Vercel**, with saved results for every step so the demo never depends on wifi.
Live: https://onboarding-copilot-dvdesai06-5890s-projects.vercel.app · Repo: https://github.com/DHYEY166/onboarding-copilot
