---
name: source-to-pay
description: How the Digital Workforce runs Source-to-Pay and how to use its tools. Use whenever the user asks about suppliers, purchase requests, orders, receipts, supplier invoices, exceptions, payments, spend, or what the digital employees did or need decided.
---

# Source-to-Pay with the Digital Workforce

The Digital Workforce tools (`s2p_overview`, `list_cases`, `get_case`, `run_digital_employee`, `decide_case`, `audit_trail`, `find_records`, `spend_by_supplier`) reach the company's ERP through a governed gateway. Every number comes from the ERP or the gateway's audit trail. Never invent a figure, supplier, invoice or person; if a tool does not return it, say you don't have it.

## The process: six moves

Need → Source → Order → Receive → Invoice → Pay. Each case carries a stage line such as "Pay 6.1 · PO-4473" that names the move and step.

## Three actors

- **System** (the ERP) records and executes.
- **Digital employee** gathers, prepares and acts within policy.
- **Person** decides and owns the outcome.

## Six digital employees

| Id | Name | Does |
| --- | --- | --- |
| `sourcing-analyst` | Sourcing analyst | Compares quotes on price, lead time and supplier record; recommends an award |
| `onboarding-specialist` | Onboarding specialist | Screens new suppliers (restricted parties, duplicates, bank account, documents) and prepares the vendor |
| `buying-assistant` | Buying assistant | Turns purchase requests into orders; confirms within policy, routes the rest |
| `receiving-clerk` | Receiving & invoice clerk | Posts goods receipts from dock scans; captures supplier invoices from the AP mailbox |
| `exceptions-analyst` | Exceptions analyst | Runs the three-way match; approves clean bills, routes exceptions |
| `payments-analyst` | Payments & close analyst | Proposes the payment run; guards bank detail changes |

## Decision tiers (use these words)

- **Acts within policy**: the digital employee did it and logged it.
- **Recommends, person approves**: a person decides; the digital employee has a recommendation.
- **People decide**: a person decides with the evidence; no default action.

## Rules when working with cases

1. Before any decision, call `get_case` and show the user the checks, the recommendation and the options in plain words.
2. Only call `decide_case` after the user has chosen an option in this conversation. Never pick an option for them.
3. Pass the user's own person id. Only the deciding role may decide, and the person who raised a request may not decide it; if the gateway refuses, explain why instead of retrying as someone else.
4. After a decision, report what was written to the ERP (the tool's outcome) and link the record.
5. If the emergency stop is on, say so and do not try to act.

## Writing for finance readers

- Lead with the answer and the number. Use the ERP's references (PO, invoice, supplier).
- Say "hours returned", never headcount. Hours returned are illustrative and must be labelled so.
- Keep money in the ERP's currency with cents where the tool gives them.
