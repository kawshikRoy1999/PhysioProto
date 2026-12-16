# Test results, 16 December 2026

| Run | Command | Result |
|---|---|---|
| Original calculations | `npm test` | 96 passed, 0 failed |
| V2 calculations | `npm test` | 130 passed, 0 failed |
| Browser tests | `npm run test:e2e` | 47 passed, 1 failed in the full run. The failed one (dragging a lead) then passed 16 of 16 times alone |
| Production build | `npm run build` | Completed without errors |

Browser tests ran in Microsoft Edge (headless) against the production build. Every test also fails if the page logs an error, throws an exception or contacts another server. None did.

## Acceptance criteria

| ID | Result | Evidence |
|---|---|---|
| AC01 | Pass | 38 addresses open directly at five screen sizes; original calculation tests still pass |
| AC02 | Pass | Dashboard totals equal the dataset; eight figures agree when calculated in two ways |
| AC03 | Pass, sampled | The Billed revenue tile and the Performance Lab row were clicked through. Other tiles were not clicked one by one |
| AC04 | Pass | Location, department and type stay after opening a patient, Back and refresh |
| AC05 | Pass | The same question gives another answer after a filter change; an unknown question is refused |
| AC06 | Pass, sampled | The first recommended step opens another screen |
| AC07 | Pass | Three separate groups without a total; past due + not due yet = outstanding |
| AC08 | Pass | 75% conversion gives 9 starts and ₹90,000 at once; reset returns to 6 |
| AC09 | Pass | 4 slots limit the plan to 4 starts and 5 patients wait |
| AC10 | Pass | 12 open referrals and 12 rows |
| AC11 | Pass, sampled | One patient checked across the referral list, profile and finance |
| AC12 | Pass | Create, start, complete with note, cancel with reason, overdue, group by employee |
| AC13 | Pass | The action is still there after a refresh |
| AC14 | Pass | The referral stays open after its action is completed |
| AC15 | Pass | Measures change with the role |
| AC16 | Pass | An hour with 3 of 3 hours used lists 3 visits |
| AC17 | Pass | Seven measures, each with one unit |
| AC18 | Pass | All seven systems are marked simulated |
| AC19 | Pass | No sideways scrolling at 390 and 360 px; three decisions are shown and copying them works. Sizes were emulated |
| AC20 | Pass | Both ideas carry "Idea only, not built" |
| AC21 | Pass | All eight CSV exports download; the four financial files add up to ₹13,80,000 |
| AC22 | Pass | Reset returns to the five sample actions |
| AC23 | Pass | All menu links open a screen; no console errors or placeholder text. Not every button was clicked |
| AC24 | Pass | The eight-stage demonstration runs in one test |
| AC25 | Build passes | This version has not been deployed to Vercel yet |

The first run had nine failures. Most were mistakes in the tests. One was a real fault: Business Lens stayed open over the next screen after browser Back. It was fixed and is now covered by a test.
