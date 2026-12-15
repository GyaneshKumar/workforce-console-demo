# Supply chain offering: how we build it

The supply chain offering for manufacturing and semiconductor companies lives in this repo, next to
Source to Pay. It has five groups (Plan, Buy, Hold, Comply, Sell) and twenty processes. All twenty
have a placeholder card on **Supply chain → Processes** (`#/flows/supply-chain`). A process turns
from *Planned* to *Working* when its scenario is registered.

All companies, people and figures are fictional (Norvik Technologies and its suppliers and
customers). Figures are illustrative.

## Where the code lives

| Path | What it holds | Who changes it |
| --- | --- | --- |
| `src/supplyChain/types.ts` | Shared types: process, scenario, beats, decision | `main` only |
| `src/supplyChain/catalog.ts` | The five groups and twenty processes | `main` only |
| `src/supplyChain/people.ts` | Who decides, including the Finance roles | `main` only |
| `src/supplyChain/registry.ts` | One line per working process | Each process branch adds one line |
| `src/components/supplyChain/ProcessWorkbench.tsx` | The shared case screen | `main` only |
| `src/pages/SupplyChainPage.tsx` | The process list and placeholder pages | `main` only |
| `src/supplyChain/processes/<process-id>/` | One process: its model, scenario and tests | That process's branch |

## Branches

- `main` is the common baseline and always runs. Changes to anything shared (the table above,
  menus, routes, styles) are made on `main` directly, never on a process branch.
- One short-lived branch per process, cut from `main`: `sc/<process-id>`, for example
  `sc/mrp-shortage-to-po`. One owner per branch.
- A process branch touches only its own folder under `src/supplyChain/processes/` and adds its line
  to `registry.ts`. That keeps merges conflict-free: the only shared line is the registry list.
- Before merging back: `npm run lint`, `npm test` and `npm run build` pass, and an architect review
  has no blocking findings. Then merge into `main` and delete the branch.
- If a process needs a shared change (a new field on the scenario, a new role), make it on `main`
  first, then merge `main` into the process branch.

## Adding a process

1. `git switch main && git pull && git switch -c sc/<process-id>`
2. Create `src/supplyChain/processes/<process-id>/` with:
   - `model.ts`: the logic, as pure functions over seeded data (no React).
   - `scenario.ts`: a `ScenarioDefinition` that turns the model's output into the case screen:
     inputs the presenter can change, five beats (trigger, analyse, recommend, decide, act),
     evidence tables, and one decision for a named role in `people.ts`.
   - `model.test.ts`: tests for the logic.
3. Add the import and the entry to `SCENARIOS` in `registry.ts`.
4. The shared checks in `src/supplyChain/catalog.test.ts` run on every registered scenario.

## The core six

| # | Process | Agents (from the semiconductors process-flow deck) | Person who decides |
| --- | --- | --- | --- |
| 4 | MRP shortage to PO | DP-1 Direct buy planner, DP-2 Purchase order release clerk | Buyer-planner; trade compliance for holds |
| 10 | Inventory optimization | INV-2 Risk analyst, INV-3 Die bank planner, INV-4 Replenishment planner, INV-6 Operations control specialist | Supply planner; Controller for reserves |
| 13 | Export classification and licensing | TC-1 Classification analyst, TC-2 Export control analyst | Export compliance manager |
| 14 | Restricted party screening | TC-3 Party screening clerk | Export compliance manager |
| 15 | Import, duty and landed cost | TC-4 Origin specialist, TC-5 Customs entry analyst | Trade compliance lead; Cost accountant (Finance) |
| 17 | Order management | OM-1 Order promising analyst, OM-2 Allocation planner | Order management lead |
