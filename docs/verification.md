# Dvorná verification · 28 December 2026

See the [29 December review and new test instructions](review.md) for the updated decision screen and expiry behaviour. The [earlier change screen](move.webp) is kept for comparison.

## What the visitor can change

The public diary shows free time, anonymous occupancy and closures over six weeks. Inspecting a date never alters a selection. The action in a free interval proposes a concrete start for the chosen length. The booking still needs explicit confirmation. Hour labels, a separate legend, hatching and written reasons accompany colour.

The owner may change the date, start or duration, including part of their existing interval. The review shows the original slot, remaining hold time and price difference. A clock refresh preserves an unfinished edit. The private calendar file and the A4 sheet use the last confirmed times.

## Protocol

All dates are ISO local dates in Europe/Bratislava. The six starts are 08:00 through 18:00 in steps of two hours. Lengths are 2, 4 and 8 hours, ending by 20:00. Boundaries are half-open. An event ending at 12:00 can precede one starting at noon.

- `GET /api/booking` supplies `today`, `now`, `days`, `busy` and `exceptions`. A busy row is an array of date, start and hours. An exception adds a reason from `equipment`, `backdrop` or `service`. No hold proof or individual expiry is public.
- `POST /api/booking` accepts at most 192 bytes in a fixed order, with `X-Studio-Action: 1` and `Content-Type: application/x-www-form-urlencoded`. The original `book`, `check` and `cancel` actions take `action, day, start, hours, code`. A `move` appends `to, at, duration, until`. A recovery request takes `action=locate`, `code` and the original `until`. The proof stays out of URLs and exports.
- `201` means a fresh reservation. `200` acknowledges a valid operation or an identical retry. `400` indicates an invalid form or range. `404` means the claimed source was not found. `409` indicates a conflicting hold or closure. A lost move response can be checked against the previous coordinates and then located by proof and expiry.
- A new booking uses its own random 128-bit proof. SQLite stores its SHA-256 digest. The guarded insert rejects a second live reservation with the same digest, including a delayed retry after the first slot was moved. Older active holds remain individually checkable and cancellable. Recovery rejects ambiguous legacy duplicates.

## One transaction

The existing [table](../schema.sql) and its key remain unchanged. The Java service starts a transaction with a guarded insert or upsert. It verifies source coordinates, duration, proof and expiry. It refuses overlapping neighbours while ignoring the identified source. A resize with the same start writes in place. For a different start the second statement checks the previous write count before releasing the exact old slot. The final lookup verifies one active result. All three statements execute in order in the local D1 adapter test using one database batch.

The expiry is copied from the original row. A move at second 599 lasts one more second. An overnight owner can still release or move a live hold for today, although every new destination must be later than today. Local reminders are independent calendar files, so an imported copy does not update automatically.

## Evidence

| Environment | Result |
| --- | --- |
| Microsoft OpenJDK 21.0.13.1 and SQLite JDBC 3.51.1.0 | 192 checks passed using fresh local files with the existing schema |
| 24 new overlapping requests | One accepted, 23 rejected |
| 24 different owners moving to the same target | One moved, 23 retained their original slots |
| One mover versus 23 new requests | One winner, no duplicate |
| Node.js 24.22.3 | Ten calculation and calendar tests passed |
| Edge 159.0.4402.78, Playwright 1.66.0 and axe-core 4.14.1 | Thirteen scenarios and 25 automated accessibility checks on the Java server |
| Local Miniflare 4.20260515.0 using the portfolio adapter draft | Seven adapter calculation and SQLite tests, 169 HTTP requests including contention and rollback, then the same thirteen browser scenarios and 25 axe checks |
| Print | Four A4 sheets rendered from desktop and mobile layouts in both languages, each one page |

The browser exercises reload after an uncertain move, a second session taking the requested interval, keyboard control, emulated touch, changing language, setup and teardown timing, private iCalendar download and print. The [screenshots](../README.md#try-it) show actual browser states with synthetic occupancy. The adapter verification used the same web client and route source on local D1. No hosted database, real venue, account or payment service was involved.

These runs cover specific application states. There was no physical mobile device, screen reader session, multi-region deployment or load certification. The day sheet has no staff identity or editing rights. Closures follow documented monthly rules in code. The identity check compares the exact source and expiry, with no separate version counter. If an owner moved away and returned to the exact same interval before expiry, a very late matching request could apply again.

## Design and engineering references

These sources were reviewed on 28 December 2026. The references inform the workflow. The illustrative rate card, monthly rules and layout are original project choices.

- [Google Calendar adjusted availability](https://support.google.com/calendar/answer/11423292?hl=en) informed the distinction between ordinary hours and dated closures.
- [Square availability search](https://developer.squareup.com/reference/square/bookings-api/search-availability) and [booking update](https://developer.squareup.com/reference/square/bookings-api/update-booking) helped separate discovery from a committed change. Dvorná has no connection to either service.
- [SQLite isolation](https://www.sqlite.org/isolation.html), [UPSERT](https://www.sqlite.org/lang_upsert.html), [changes()](https://www.sqlite.org/lang_corefunc.html#changes) and [D1 batch semantics](https://developers.cloudflare.com/d1/worker-api/d1-database/) inform the guarded write and transaction order.
- [W3C date picker guidance](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/), [status messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html), [target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) and [reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) informed focus restoration, feedback and mobile controls.
- [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545) informed the calendar export. Start and end are UTC instants calculated from local studio time. The event stays transparent.

The existing illustrative photograph and original project credits are preserved. AI assistance was used for implementation, interface design, documentation and test preparation. See the [README](../README.md#scope) for the font licence and original image credit.
