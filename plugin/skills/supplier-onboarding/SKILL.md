---
name: supplier-onboarding
description: Works new supplier requests (Source 2.7) and bank detail changes. Use when the user asks about onboarding a supplier, screening results, missing supplier documents, or a supplier changing bank details.
---

# Supplier onboarding (Source 2.7) and bank detail changes (Pay 6.3)

## Onboarding

The Onboarding specialist screens each supplier portal submission:

1. restricted parties screening;
2. not already a supplier (similar names);
3. bank account not used by another supplier;
4. documents complete (tax form, bank letter, insurance, signed code of conduct);
5. tax ID format.

Outcomes:

- Documents missing: it chases the supplier itself (Acts within policy); nothing is created yet.
- All checks pass: the supplier master lead approves; approval creates the vendor, its bank account and payment terms in the ERP.
- Screening match: People decide; recommend rejecting. Never suggest working around a screening match.

A supplier reaches the ERP only when a person approves it.

## Bank detail changes

Treat every bank change as a possible payment fraud attempt. The Payments & close analyst checks the sender's domain, a call-back to a known contact, whether the account belongs to another supplier, and whether the account moves country. While a change is open, that supplier's bills are left out of payment runs. The controller decides.

When you present a bank change, state the money at stake and each failed check plainly.
