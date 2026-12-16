# Business metric definitions

All figures come from the demo dataset and follow the period, location and department filters unless a line says otherwise. A zero denominator shows "—", never 0%. Targets, prices and thresholds are illustrative and must be agreed with PhysioQinesis.

## Money

| Metric | Definition |
|---|---|
| Billed revenue | Sum of net invoice amounts dated in the period |
| Target achievement | Billed revenue ÷ target |
| Gap to target | Target − billed revenue. A shortfall against plan, not lost revenue |
| Collected | Payments recorded by the end of the period |
| Outstanding | Billed − collected. Always equals past due + not due yet |
| Past due | Unpaid balance after the payment term: 14 days at owned units, 30 days at collaborations |
| Average per patient | Billed revenue ÷ distinct patients with an invoice |
| Direct costs | Staff and consumables of the unit |
| Shared costs | Rent, reception and software, split by available room hours |
| Operating profit | Billed revenue − direct costs − shared costs |
| Revenue by service | Sum of invoice lines. Adds up to billed revenue |
| Revenue by employee | Employee named on the invoice. Not a measure of care quality |

## Opportunities

Three groups that are **never added together**: Collection (already billed), Operational inefficiency (work or time without billing) and Growth (possible new sales).

| Type | Group | How it is found | Value shown |
|---|---|---|---|
| Balances past due | Collection | Unpaid after the payment term | Unpaid balance |
| Balances not due yet | Collection | Unpaid, still inside the term | Unpaid balance |
| Visits without an invoice | Inefficiency | Completed visit with no invoice, package or programme | List price of the visit |
| Missed visits not made up | Inefficiency | Cancelled or no-show, no visit to the same department within 7 days | List price of the slot |
| Free staff hours | Inefficiency | Employees below 65% use of time | Hours only |
| Referrals not converted | Growth | Open referrals, by destination | First programme at list price |
| Packages ready to renew | Growth | 2 or fewer sessions left, or ending within 14 days | 10 sessions at list price |
| Recommended other services | Growth | Suitable service not used, no referral yet. A practitioner approves | First programme at list price |

## Patients

| Metric | Definition |
|---|---|
| Active patients | Distinct patients with an attended visit |
| Enquiry conversion | Enquiries that became patients ÷ all enquiries |
| Referral conversion | Converted referrals ÷ referrals eligible in the period |
| Programmes completed | Completed ÷ (completed + stopped) |
| Returning patients | Patients active in both months ÷ patients active in the month before |
| Sessions used | Sessions attended ÷ sessions bought in running packages |
| Cost per new patient | Recorded marketing spend ÷ enquiries that became patients |
| Billed so far | Invoices of the patients from that channel. History, not a forecast of lifetime value |

## People and capacity

| Metric | Definition |
|---|---|
| Use of time (utilisation) | Attended appointment hours ÷ available hours |
| Attendance | Attended ÷ all appointments |
| Goal state | Met = target reached. Close = within 10%. Below = further away. No data = nothing to measure |
| Busy and free hours | Used = attended hours. Free = open hours − attended hours, per weekday and hour. The days add up to the monthly figure |
| Decide today | At most three: the oldest late action first, then the most important opportunities without a person, each of a different type |

## Performance Lab

| Metric | Definition |
|---|---|
| Tested more than once | Athletes with results on two or more dates ÷ athletes tested |
| Next test due | Last test + 42 days. Overdue = before 30 Nov 2026, due soon = within 21 days |
| Change | Latest result − first result of the same measure, device and unit |
| Usual variation | Illustrative limit per measure. A smaller change is described as "within the usual variation" |

There is no combined score, injury prediction, diagnosis or clearance.

## Growth Planning

- **Convert more referrals:** starts = the smaller of (open referrals × conversion, rounded) and the free slots. Sales = starts × programme value. After delivery cost = sales − starts × delivery cost. Default: 12 × 50% = 6 starts, 6 × ₹10,000 = ₹60,000.
- **Fill free staff time:** extra hours = available hours × (planned use − current use). Extra visits filled = the smaller of (extra hours ÷ visit length, rounded down) and the number of extra visits you expect patients to ask for. Sales = extra visits × value per visit.
- The other two cases change only one assumption: conversion by 25 points, or expected visits by 40%. This is arithmetic on assumptions, not a forecast.
