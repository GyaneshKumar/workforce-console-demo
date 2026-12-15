# Live operations demo script (about 15 minutes)

Audience: a CFO and their controller. Everything runs on real records in the Odoo sandbox (Norvik Technologies, fictional). Hours returned are illustrative.

## Before the call

1. On the morning of the demo: `npm run demo:build` (due dates follow the build day).
2. Start the gateway with reset on and the console: see the README, "Live operations".
3. Open the console at **Source to Pay → Live operations**, and Odoo in a second tab, signed in with the demo viewer login from `.env.odoo`.
4. Press **Reset demo** so every walkthrough starts from the same records.

## 1. Where we start (1 minute)

Point at the top row: touchless rate (about 91% over 120 approved bills), approved but not yet paid, due in the next 7 days, 90-day spend. Say: "These are read from the ERP right now, not a slide." In Odoo, show the 36 draft vendor bills waiting.

## 2. Run the digital employees (1 minute)

Press **Run all digital employees**. In about 15 seconds, roughly 43 items are done within policy and 19 come to people. The "What happened" feed shows each action. Message: *the routine work is done before anyone logs in, and every exception arrives with its evidence.*

## 3. Exceptions analyst: three-way match (3 minutes)

- 29 bills matched and approved without a person. Open one in Odoo: it is posted, and the chatter says who approved it and why.
- Act as **David Patel (AP lead)**. Open **Ostara Memory KK invoice OMK-INV-5530**: billed $318.50 against $310.00, 2.7% over the 2% tolerance. Choose **Hold and ask for a credit note**. The bill stays a draft and is left out of the payment run.
- Open **Birchfield Magnetics … BML-INV-70217**: the same invoice number was already approved. **Cancel the duplicate** and say what it saved ($31,490).
- Value: touchless rate, cost per invoice, no duplicate payments.

## 4. Payments & close analyst: fraud caught (3 minutes)

- Open **Bank detail change for Linden Precision Machining LLC**: a look-alike email domain, no call-back, and the account moves to another country. About $154,000 of approved bills would have gone to the new account.
- Open the **payment run**: Linden's bill due this week is held, and the reason is shown.
- Act as **Claire Bennett (Controller)**. Reject the bank change, then release the payment run. In Odoo the bills now show as paid. Press **Run all** again: a new run picks up Linden's bill now that the change is closed.
- Value: cash control and fraud prevention without slowing the run.

## 5. Onboarding specialist: supplier onboarding, Source 2.7 (2 minutes)

- Three submissions: Tembusu (clear), Orion Gulf (restricted parties match), Lumen Ridge (documents missing, chased automatically).
- Act as **Rafael Costa (Supplier master lead)**. Approve Tembusu: the vendor, its bank account and Net 30 terms appear in Odoo. Reject Orion Gulf.
- Value: days to onboard and no unscreened supplier in the master data.

## 6. Buying assistant and sourcing analyst (3 minutes)

- Four purchase requests were confirmed within policy. As **Owen Carter (Procurement operations lead)**, open REQ-7106: an off-contract supplier at $5.95 against the $5.30 contract. **Switch to the contract supplier** to save $3,900 on one order.
- As **Hannah Brooks (Category manager)**, open the cold plate award: the cheapest quote (Saltire, $128) is 62 days with 81% on time; Rensel ($135, 30 days, 92%) scores best. Award it: one PO is confirmed and two quotes are cancelled in Odoo.
- Value: contract compliance and better awards made in minutes.

## 7. Receiving & invoice clerk (1 minute)

Nine dock scans became goods receipts, including a short delivery left open as a backorder. One over-delivery waits for **Tom Gallagher (Receiving clerk)**. Three supplier emails became draft bills, and the match then caught a 3.5% price rise on one of them.

## 8. Controls (1 minute)

- Try deciding a case as the wrong person: the console refuses and names the role that decides.
- Press **Emergency stop**: every run and write stops until it is lifted.
- Show the audit trail in "What happened" and the chatter notes in Odoo.

## 9. The same work in Claude (2 minutes)

In Claude with the plugin installed: `/cfo-brief`, then "why is the Ostara invoice on hold?", then `/payment-run`. Claude answers from the same live records and decides only when the controller says so.
