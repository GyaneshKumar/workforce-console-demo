---
description: Run the three-way match and walk through the invoice exceptions waiting for a decision
---

1. Run `receiving-clerk` then `exceptions-analyst` with `run_digital_employee`, and report what each did.
2. List the exceptions waiting for a decision (`list_cases`, status "To decide", agent `exceptions-analyst`), grouped by type, with amounts and the total on hold.
3. Ask which one to open. For the chosen case, show the checks and options from `get_case`, and decide only when the user chooses an option.
