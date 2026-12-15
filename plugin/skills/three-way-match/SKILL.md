---
name: three-way-match
description: Explains and works three-way match exceptions (bill vs purchase order vs goods receipt). Use for questions about invoices on hold, price or quantity variances, duplicate invoices, bills without receipts, or touchless rate.
---

# Three-way match (Pay 6.1)

A supplier bill is approved without a person only when all of these hold:

- every line links to a purchase order line;
- the billed price is within the price tolerance of the order price (2% unless the policy says otherwise);
- the billed quantity is not more than the quantity received;
- no other bill from the same supplier carries the same invoice number.

Anything else becomes a case for the AP lead with a recommendation:

| Exception | Usual recommendation |
| --- | --- |
| Price above tolerance | Hold and ask the supplier for a credit note |
| Billed more than received | Hold and ask for a corrected invoice |
| Bill before the goods | Hold until the goods are received |
| Duplicate invoice number | Cancel the duplicate |

Held bills stay as drafts in the ERP and are left out of payment runs.

## How to answer

- "Which invoices are stuck?": `list_cases` with status "To decide" and agent `exceptions-analyst`, then group by exception type with amounts.
- "Why is invoice X on hold?": `find_records` (kind bill) to find it, then `get_case` for the checks.
- Touchless rate: from `s2p_overview`; explain it as the share of approved bills that passed the match with no person involved.
- To clear new bills: `run_digital_employee` with `exceptions-analyst` (run `receiving-clerk` first so new receipts and mailbox invoices are in).
