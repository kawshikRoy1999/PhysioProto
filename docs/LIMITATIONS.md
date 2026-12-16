# Known limits and simulated capabilities

| Area | What you see | What it really is |
|---|---|---|
| Data | Patients, invoices, visits, tests | Synthetic, fixed at 30 Nov 2026. October and November 2026 only. The appointment board opens any other date, but days before October are empty |
| Connected systems | Status, sync time, issues | Simulated. No connection, credential or network request |
| Business Lens | Answers to business questions | Fixed rules over the demo data. Typed questions are matched by keywords. No AI model |
| Growth Planning | Sales and starts | Arithmetic on your assumptions. Not a forecast |
| Share, on Today's Priorities | WhatsApp and Email previews, Copy text | Copy works. The previews only show the text; nothing is sent |
| Action Centre | Assign, progress, history | Saved in this browser only. Nobody is notified; other devices do not see it |
| Busy and free hours | Used and free hours per day and hour | The hourly roster is an assumption. The HRMS sample holds monthly hours only. The demo day runs from 9:00 to 14:00 because the sample appointments do. These are not the clinic's opening hours |
| Appointment hours | Bookings from 8:00 to 20:00 | Our assumption, the clinic has to confirm it. Every therapist is open all day. Past days show the sample visits, 9:00 to 14:00 only. Reports do not use these hours |
| Lead board and appointments | New enquiries, bookings, moves, cancellations, attended or missed | Saved in this browser only. GritUp and the reports do not change, and nobody is notified |
| Goals by role, payment terms, list prices, shared costs | Targets and rules | Illustrative, to be agreed |
| Device results | VALD, VO2 Master, OVR values | Invented values in realistic units. Not real device output |
| Practitioner review | Approved / awaiting review | Sample labels. The app never decides suitability |
| Later phases, patient and academy ideas | A proposed order and two read-only screens | Ideas for later. No sign-in, booking or payment |

**Not included:** sign-in, roles, audit, server, database, backups, real messages, accounting or clinical validation.

**Not tested:** Safari and Firefox, real phones (sizes were emulated in Edge), screen readers, and a formal contrast audit. White text on the brand orange has a contrast of 3.15 : 1. It matches physioqinesis.com, but is below the 4.5 : 1 guideline for small text.
