# Demo script (60 seconds, saved mode)

Live: https://onboarding-copilot-dvdesai06-5890s-projects.vercel.app
Repo: https://github.com/DHYEY166/onboarding-copilot

Keep every "Use saved result" box ticked (default). Untick only if the wifi is good and you want to show live AI.

| Time | Click | Say |
|---|---|---|
| 0:00 | (page open, scroll to Step 1) | "I'm a forward deployed engineer. My job is getting a customer from a messy call to a working demo." |
| 0:05 | Step 1 → **Find gaps** | "Here's a discovery call with a logistics customer. The AI pulls out requirements, risks, and the questions I should ask, and every item cites the transcript line." |
| 0:15 | Point at the purple **never stated** card (A3) and the red **contradiction** card (A1) | "It caught that they want on-time performance but never told us the promised delivery date, and that 'all weights are pounds' contradicts 'Calgary enters kilos'." |
| 0:22 | Step 2 → **Propose mapping** | "Here's their messy export: cryptic columns, three date formats, CAD and USD, JSON stuffed in a column. The AI proposes a mapping with confidence scores." |
| 0:30 | Point at the orange rows and the disabled **Apply** button | "Code flags anything uncertain, below 0.8 or messy data, and Apply stays locked until I decide. In live mode this is the eve agent pausing itself for my approval." |
| 0:38 | Type **0.73** in the CAD→USD box, click **Approve** on the rest, then **Apply mapping** | "I make the judgment calls, like the exchange rate. The transform runs as real code in an isolated Vercel Sandbox, not the AI guessing row by row." |
| 0:47 | Point at the **Ran in Vercel Sandbox** badge, valid/failed counts, before/after rows | "36 rows clean, 14 fail validation, and it tells me exactly why." |
| 0:52 | Step 3 → **Build dashboard** | "And the customer gets a dashboard in their own words: loads, lanes, linehaul spend." |
| 0:57 | — | "AI does the grunt work. The human does the judgment." |

Backup: if anything live fails, tick "Use saved result" on that step and click its button again.
Extra: Step 1 has a **Load example…** dropdown with six other industries (live AI) and accepts pasted or uploaded transcripts; Step 2 accepts an uploaded CSV/JSON (runs the eve agent live).

# What I built

**Customer Onboarding Copilot** turns a customer discovery call and a messy data export into a working demo, with a human approving every uncertain call. Step 1 uses a single structured-output call through **Vercel AI Gateway** (Claude Opus, falling back to Haiku) to extract requirements, contradictions, never-stated requirements and risks, each citing transcript lines. Step 2 is an **eve** agent with two tools: it profiles the data and proposes a column mapping, then eve's approval policy pauses `apply_mapping` until a person approves the flagged mappings. Code, not the model, decides what gets flagged, and the transform runs as real code with zod validation inside a **Vercel Sandbox**. Step 3 shows a dashboard in the customer's own terms. Built with **Next.js on Vercel**, with saved results for every step so the demo never depends on wifi.
Live: https://onboarding-copilot-dvdesai06-5890s-projects.vercel.app · Repo: https://github.com/DHYEY166/onboarding-copilot
