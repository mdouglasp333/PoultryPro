---
name: PoultryPro explicit credit use
description: Defines when customer credit may be applied to poultry sales.
---

Customer credit must only be consumed when the user explicitly selects Apply Credit. Fully Paid, Credit, Partial, discounts, and zero-total invoices must not automatically enable applied-credit mode.

**Why:** A fully discounted broken-egg sale had a zero invoice total. The former comparison treated a zero customer balance as sufficient credit and then rejected the sale for having no credit.

**How to apply:** Keep applied credit as an explicit request field and independently validate the available balance only when that field is true.

When existing credit and new cash settle one sale, track prior credit consumed independently from cash retained. The client can leave a new advance from excess cash while consuming old credit in the same purchase.

**Why:** Invoice total minus cash retained cannot reveal credit consumed once cash retained exceeds the post-credit amount due. Using that difference understates credit use and mislabels the new advance.

**How to apply:** Show the old credit used, actual cash kept, returned change, and newly held advance separately on the receipt and customer account. Cash leaving as change must not become customer credit.