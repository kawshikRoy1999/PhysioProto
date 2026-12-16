# Screens and routes

Every route opens directly and after a refresh. Add `?period=2026-11|2026-10|2026-10..2026-11&location=…&department=…` to set the filters.

| ID | Menu | Screen | Route | Main parameters |
|---|---|---|---|---|
| S01 | Monitor | Business Overview | `#/dashboard` | |
| S10 | Monitor | Today's Priorities | `#/priorities` | |
| S02 | Investigate | Departments | `#/departments` | |
| S03 | Investigate | Department detail, with Performance Lab intelligence on PER | `#/departments/:id` | `athlete` |
| S04 | Investigate | Patient Journey, lifecycle and retention | `#/journey` | `tab=referrals\|leads\|active\|programmes\|lifecycle`, `stage`, `channel` |
| S05 | Investigate | Patient profile | `#/patients/:id` | `section`, `referralId` |
| S06 | Investigate | Staff & Resources, goals by role, busy and free hours | `#/utilisation` | `tab=staff\|rooms\|equipment\|goals\|hours`, `staffId`, `role`, `kind`, `day`, `hour` |
| S07 | Investigate | Eight reports | `#/reports/:type` | `revenue`, `mix`, `profitability`, `outstanding`, `referrals`, `staff`, `appointments`, `assessments` |
| S11 | Act | Revenue and opportunity intelligence | `#/opportunities` | `type`, `category`, `priority`, `view=issues\|records` |
| S14 | Front desk | Lead board: enquiries by stage, new enquiry form | `#/leads` | `leadId`, `source`, `stage` (phones), `more` |
| S15 | Front desk | Appointment board: one day by therapist or room, booking form. Any past or future date | `#/appointments` | `date`, `by=room`, `visitId` |
| S16 | Front desk | Missed appointments of all dates, and what happened next | `#/appointments/missed` | `start`, `end`, `view=none\|booked\|came`, `visitId` |
| S17 | Front desk | One appointment: mark as attended, did not come, move, cancel, book again | `#/appointments/:id` | `from=missed` |
| S09 | Act | Action Centre | `#/actions` | `view=attention\|overdue\|done\|cancelled\|all`, `by=department\|employee`, `actionId` |
| S12 | Plan | Growth Planning | `#/planning` | `plan=capacity`, `conv`, `value`, `slots`, `weeks`, `cost` |
| S08 | Connect | Connected Systems | `#/integrations` | `tab=options\|quality\|checks`, `source`, `issue` |
| S13 | Connect | Later phases | `#/later-phases` | `view=patient\|academy` |

**Business Lens** is a conversation in a side drawer, opened from the top bar on every screen. It keeps the filters of the screen behind it.

The earlier addresses `#/brief` and `#/experiences` still open the right screens.
