# Workforce Console (demo)

An interactive demo of a CFO's console for a digital workforce across three areas: procurement (Source to Pay), inventory and trade compliance. Everything runs in the browser on seeded data for **Norvik Technologies, a fictional company**. No real client data goes in this repo.

## Run it locally

You need Node.js 22 or newer.

```bash
git clone https://github.com/GyaneshKumar/workforce-console-demo.git
cd workforce-console-demo
npm install
npm run dev
```

Open http://localhost:3000. The app opens on Home, signed in as Elena Marsh (CFO).

`npm install` uses the `.npmrc` setting `legacy-peer-deps=true` because of a peer-version mismatch between Vite and esbuild. Bun also works: `bun install` then `bun run dev`.

Only the **Ask** tab calls Gemini. To try it, copy `.env.example` to `.env` and put your own `GEMINI_API_KEY` in it. Never commit `.env`; `.gitignore` already blocks it.

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run lint` | Type-checks the project (`tsc --noEmit`) |
| `npm run build` | Builds the app into `dist/` |
| `npm run preview` | Serves the built app |

## Find your way around the demo

- **Tour** (top bar) runs guided walkthroughs: the full story, Source to Pay, Inventory, Trade compliance, and Admin: change a workflow.
- **Demo controls** has **Reset demo**. Press it before every run, because it restores the open decisions and signs Elena back in.
- **Switch signed-in person** (bottom of the sidebar) swaps Elena (CFO) for Morgan Ellis (Admin). Only an admin can edit the Source to Pay workflow.

## Where the code lives

| Path | Contents |
| --- | --- |
| `src/pages/` | One file per screen (Home, Inbox, Ask, flows, cases, briefs) |
| `src/components/` | Shared UI, including the tour (`TourOverlay`) and the Source to Pay workflow editor (`s2p/editor/`) |
| `src/data/` | Seeded demo data: cases, digital employees, metrics, workflows |
| `src/types/`, `src/utils/` | Shared types and helpers |
| `metadata.json` | App metadata used by Google AI Studio |

## How to contribute

GitHub is the master copy. `main` should always run and should always be demo-ready.

1. Create a branch from `main`, for example `fix/inventory-tour-copy`.
2. Make your change and run `npm run lint` and `npm run build`.
3. Open a pull request into `main` that says what changed and why, with a screenshot for any visual change.
4. Gyanesh reviews and merges. Don't push straight to `main`.

### Changes made in Google AI Studio

The app was first built with prompts in Google AI Studio, which is connected to this repo and syncs to `main`. To keep the two in step:

- In AI Studio, pull the latest from GitHub (the GitHub panel) **before** you send a prompt.
- Push from AI Studio straight after a prompt, so that changes don't pile up on either side.
- If a pull request is open on the same files, merge it or close it first.

## Content rules

The demo is shown to clients, so:

- Use fictional data only (Norvik Technologies). Never add real client names, people, documents or figures.
- Never show internal agent, model or platform names on screen.
- Label any projected or estimated figure "illustrative".
- Follow the brand: navy `#1E3C53`, sage `#ACC384`, tan `#DBC6AB`, light blue `#DBE8F4`, light green `#E9F4DA`, cream `#F6E8CC` and off-white `#FFFEEE`. Use EB Garamond for headings and IBM Plex Sans for body text. Never use pure white backgrounds or black text.
