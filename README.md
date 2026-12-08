# Workforce Console (demo)

An interactive demo of a CFO's console for a digital workforce in one process: Source to Pay (procurement through payment, with trade compliance as a role inside it). Everything runs in the browser on seeded data for **Norvik Technologies, a fictional company**. No real client data goes in this repo.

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

No screen calls a language model. The **Ask** tab answers from recorded answers written from the seeded story. **Language model** in Demo controls: Recorded (the default) gives that answer, Live says no model is connected and gives the same answer, Off replies with a notice. You need no API key: `GEMINI_API_KEY` in `.env.example` is left over from Google AI Studio and nothing reads it. Never commit `.env`; `.gitignore` already blocks it.

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run lint` | Type-checks the project (`tsc --noEmit`) |
| `npm run build` | Builds the app into `dist/` |
| `npm run preview` | Serves the built app |

## Find your way around the demo

- **Tour** (top bar) runs two guided walkthroughs: One part, from purchase order to refund claim (recommended), and Admin: change a workflow.
- **Demo controls** also has **Tembusu evidence received**: after Priya Raman chooses Wait for evidence on S2P-6105, it makes the supplier's origin evidence arrive and moves the demo clock to 14:10.
- **Demo controls** has **Reset demo**. Press it before every run, because it restores the open decisions and signs Elena back in.
- **Switch person** (top bar) lists the Source to Pay people with their role and scope; pick one to sign in as them, for example Morgan Ellis (Admin). Only an admin can edit the Source to Pay workflow.

## Live sandbox (optional)

By default the demo runs on seeded data and needs nothing else. **Live sandbox** connects it to real systems holding Norvik's fictional records. Slice 2a connects Odoo Community 19, which plays Norvik's ERP and purchasing system, and shows its live status on Integrations.

You need Docker Desktop as well as Node.js.

```bash
docker compose up -d     # Odoo 19 and its Postgres on http://localhost:8069 (first start takes about a minute)
npm run odoo:setup       # names the company Norvik, creates the gateway's non-admin user, writes two 90-day API keys to .env.odoo
npm run seed:odoo        # loads Norvik suppliers, products, purchase orders, receipts and draft bills (safe to re-run)
npm run gateway          # integration gateway on http://127.0.0.1:8787
npm run dev              # the app; Vite sends /api to the gateway
```

Then open **Demo controls**, set **Data source** to **Live sandbox**, and go to **Integrations**. Reset demo switches back to Seeded.

- The browser never sees a key. The gateway holds them, refuses any host not on `SANDBOX_HOSTS` (default `localhost,127.0.0.1`), and keeps a call log of request hashes, not bodies (`/api/calls`).
- `.env.odoo` is git-ignored. Re-running `npm run odoo:setup` revokes the old keys and issues new ones.
- To start Odoo from empty: `docker compose down -v`, then the steps above.
- Odoo's admin login for poking around is `admin` / `admin`; it is a local sandbox only.
- Gateway tests: `npm run test:gateway` (no live system needed).

What the seed contains: seven active suppliers (SUP-1041 to SUP-1047) with fictional bank accounts, six NVK products billed on received quantities, and four purchase orders: PO-4468 (clean match), PO-4473 (price variance), PO-4478 (quantity variance, 300 still to receive) and PO-4482 (open, nothing received). Onboarding samples such as Tembusu Microdevices are not in Odoo: a supplier reaches the ERP only when a person approves it. PO-4471 (Tembusu, lot L-2211) is the seeded story's order and lives only in the browser seed, where it matched cleanly at step 5.2.

## Live operations: the working model

**Source to Pay → Live operations** is not seeded. Six digital employees work on Norvik's records in the Odoo sandbox: they read real orders, receipts and bills, act within policy (post a bill, confirm an order, post a receipt), and send everything else to the right person with the evidence and a recommendation. A person's decision is written back to Odoo, noted in the record's chatter and kept in the gateway's audit trail.

```bash
npm run demo:build       # once: fresh Odoo, setup, full Norvik seed, then a snapshot (about 4 minutes)
DEMO_RESET_CMD="npm run demo:reset" npm run gateway   # gateway on :8787, with the Reset demo button on
npm run dev              # the console on http://localhost:3000, then Source to Pay → Live operations
```

- **Data**: 40 suppliers, 26 parts, 175 purchase orders and 156 bills over three months, plus this week's work: 36 bills waiting for the match (with price, quantity, early-bill and duplicate exceptions), 10 orders on their way with dock scans, 6 purchase requests, a three-quote sourcing event, 3 supplier portal submissions and 2 bank detail changes (one is a fraud attempt). All fictional.
- **Reset**: `npm run demo:reset` (or the Reset demo button) restores the snapshot in about 8 seconds and clears the agents' cases. Due dates are relative to the day of `demo:build`, so rebuild on the morning of a demo.
- **Odoo**: open records from any case. `.env.odoo` holds a read-only demo login (`ODOO_VIEWER_LOGIN` / `ODOO_VIEWER_PASSWORD`).
- **Rules the agents follow**: price tolerance 2%, buyer limit $25,000, payment run horizon 7 days, sourcing weights 50/30/20 (`gateway/src/live/fixtures.ts`). Only the deciding role may decide; the person who raised a request may not; the emergency stop blocks every run and write.
- Demo walkthrough: [docs/demo-script.md](docs/demo-script.md).

## Claude plugin

The same digital employees work from Claude. `plugin/` is a Claude plugin: four skills (Source-to-Pay, three-way match, supplier onboarding, CFO brief), five commands (`/ask-procurement`, `/invoice-exceptions`, `/onboard-supplier`, `/payment-run`, `/cfo-brief`) and a connection to the gateway's MCP server at `/mcp` (8 tools: overview, cases, decisions, audit trail, ERP lookups, spend).

```bash
# Claude Code, against a local gateway
claude --plugin-dir ./plugin
# or install from this repository as a private marketplace
/plugin marketplace add gyaneshkumar/workforce-console-demo
/plugin install digital-workforce-s2p@growtharc-digital-workforce
```

Set `DW_MCP_URL` (default `http://localhost:8787/mcp`) and `DW_MCP_TOKEN` to reach a hosted gateway. The gateway requires `MCP_TOKEN` before it will listen beyond localhost (`GATEWAY_HOST`).

## Where the code lives

| Path | Contents |
| --- | --- |
| `src/pages/` | One file per screen (Home, Inbox, Ask, flows, cases, briefs) |
| `src/components/` | Shared UI, including the tour (`TourOverlay`) and the Source to Pay workflow editor (`s2p/editor/`) |
| `src/data/` | Seeded demo data: cases, digital employees, metrics, workflows |
| `src/types/`, `src/utils/` | Shared types and helpers |
| `src/integrations/` | Browser side of the live sandbox: reads connector status from the gateway |
| `gateway/` | Integration gateway (Node, TypeScript): holds sandbox keys and calls Odoo; Odoo setup and Norvik seed |
| `gateway/src/live/` | The six digital employees, their policy, cases, audit trail and `/api/live` |
| `gateway/src/mcp.ts` | MCP server for the Claude plugin |
| `plugin/` | The Claude plugin: skills, commands, MCP connection |
| `metadata.json` | App metadata used by Google AI Studio |

## How to contribute

GitHub is the master copy. `main` should always run and should always be demo-ready.

1. Create a branch from `main`, for example `fix/tour-copy`.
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
- Follow the Porcelain and cobalt system in `src/styles/tokens.css`: porcelain ground `#F6F7F9`, white cards, ink `#141A2A` text, muted `#5D667A` secondary text, and one cobalt `#2240C4` for action and selection only. Amber `#C9801A` means only "a person is needed", red `#B03A2A` only a problem or gap, green `#2B7A4B` only passed or good; every state also has words. Use Hanken Grotesk (400, 500, 600, bundled with the app, no web font link) for everything. Keep text at 4.5:1 contrast or better.
