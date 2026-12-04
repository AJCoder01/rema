# Product decisions

## The first shopper

Rema follows someone who buys groceries and cooks for themselves. The decision begins with a real invitation. They want a spending limit for a place a friend suggested and a way to adapt if the evening or the next shop costs more than planned.

The product hypothesis is that a person will return to the same plan after a surprise if the next choice takes less effort than starting over. That hypothesis still needs observation with shoppers.

## What the owner chose

- Start with a few financial figures. Ask for meal details when the shopper needs them.
- Let people choose suggestions, change plans freely and see the effects on the remaining days. Show both outcomes when goals compete.
- Check a proposed outing, including the shopper’s share and travel. Let the final cost replace the estimate.
- Accept the actual product, brand, serving and label. Recalculate protein and offer feasible ways to close the gap.
- Compare entire baskets across stores. Prepare one cart on request. The shopper controls purchase.
- Make the result a portfolio project. Monetisation is deferred.

## Decisions made for this release

| Choice | Reason and consequence |
| --- | --- |
| Personal setup, INR, one active spending period | A balance and a final date are enough to start. The shopper can add a locality when comparing stores. Editing the plan keeps its history. Separate archived cycles remain future work. |
| Familiar food and a user-selected goal | A label may give protein per serving or per 100 g. Rema normalises confirmed inputs and preserves an unknown value when evidence is ambiguous. |
| Small changes first | A swap shows the difference for one serving. Pantry ideas use at most two known foods and one usual portion of each. The shopper chooses what to eat and log. |
| One named food for a priced protein gap | A single confirmed label makes the trade-off explainable. Both scenarios keep the rest of the shopping list. If a target is infeasible the result says so. |
| Private quotes, seven-day freshness window | Entering local prices costs effort. It makes store, stock, fees and source clear. Seven days is a product assumption to test against receipts. |
| Local label recognition | A photo can include sensitive details. Processing it in the browser reduces disclosure and avoids a per-image service charge. Ambiguous readings require manual entry. |
| Explicit cart review | A shopping list works at any store. Exact Shopify variant mappings enable a merchant handoff. Live retailer feeds, payment and automatic purchases require separate work. |

## Where the product competes

YNAB already helps people decide what money is for, and Eat This Much generates meal plans and shopping lists around dietary preferences and budgets. The distinctive scenario to test is what happens between those tasks. Can a shopper accept dinner, replace an unavailable food, and see the cost of maintaining their goal in the same plan? [YNAB Method](https://www.ynab.com/ynab-method) · [Eat This Much](https://www.eatthismuch.com/)

Retailer access is the main external dependency. Public listings alone cannot establish an address-specific checkout total. Some terms restrict collection of catalogue data. Rema compares only prices, fees and stock the shopper records. A future provider needs rights to compare and display quotes, coverage by locality, stock, fees, product identifiers, a freshness policy and a measured cost per successful cart. [BigBasket terms](https://www.bigbasket.com/fp/web/terms-and-conditions/) · [Shopify cart links](https://shopify.dev/docs/apps/build/checkout/create-cart-permalinks)

## What to validate next

Watch a shopper answer an invitation without help. Ask what the spending ceiling protects and how much is flexible tomorrow. Repeat after a higher bill. Record whether the person can explain the change and whether the language makes returning easier.

Compare the first quoted basket with the actual receipt. Track missing packs, fees, mismatched labels, time spent entering prices and instances where Rema said a basket fit but checkout exceeded the available amount. These observations determine whether a licensed feed or receipt import would help more.

The next useful assistant could turn a receipt or invitation into a proposed edit with highlighted source text. Keep calculations deterministic, show uncertain fields and require confirmation before spending, changing a goal or opening a merchant. Shared plans, wider nutrition coverage and community price reporting need evidence of demand and a separate consent model.
