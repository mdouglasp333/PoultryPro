---
name: PoultryPro explicit credit use
description: Defines when customer credit may be applied to poultry sales.
---

Customer credit must only be consumed when the user explicitly selects Apply Credit. Fully Paid, Credit, Partial, discounts, and zero-total invoices must not automatically enable applied-credit mode.

**Why:** A fully discounted broken-egg sale had a zero invoice total. The former comparison treated a zero customer balance as sufficient credit and then rejected the sale for having no credit.

**How to apply:** Keep applied credit as an explicit request field and independently validate the available balance only when that field is true.