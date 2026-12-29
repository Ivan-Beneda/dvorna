# Dvorná

Plan a shoot at a fictional daylight studio in Bratislava. Inspect the day sheet, account for setup time, hold a session and change it without giving up the original first.

[Slovenský návod](docs/guide-sk.md) · [Changing a hold and reproducing the checks](docs/review.md) · [Booking protocol](docs/verification.md)

[Open the demo](https://ivan-beneda.vezen.chatgpt.site/?p=dvorna&lang=en) · [Slovenská verzia](https://ivan-beneda.vezen.chatgpt.site/?p=dvorna) · [Portfolio source](https://github.com/Ivan-Beneda/portfolio)

![Studio calendar with available times for the selected session length](docs/preview.webp)

## Try it

1. Try four hours, expand **6 weeks**, set **14:00** and **Weekends only**, then choose a Sunday. Use the arrow keys to navigate or Escape to return without choosing a new date.
2. Select **Edit timings**. With 45 minutes for setup and 30 for packing down, a 14:00–18:00 rental leaves 165 minutes to shoot, from 14:45 to 17:30. Changing these two margins never moves the booked interval or alters the rate.
3. Open another independent browser session. Choose the same date and 16:00 for two hours. Hold the original four-hour slot, then try the overlapping one before refreshing. The second tab offers available times and waits for a new selection.
4. Choose **Change date, time or length**. Compare the dates, hours and rates above **Save change**. On a day without a closure, moving from 10:00–14:00 to 08:00–16:00 adds €76. The countdown is the time left on the first hold. **Keep original** exits without sending a change. Escape dismisses the six-week view first, then discards changes.
5. Open **Day sheet and opening hours** to inspect another date without changing your selection. Selecting a maintenance date shows its closed hours alongside remaining free intervals.
6. Save a calendar reminder, print the shoot plan or release the slot. A hold expires ten minutes after it was first made. A change does not restart this timer.

[Six-week calendar](docs/calendar.webp) · [Studio plan and timings](docs/planner.webp) · [Day sheet](docs/day.webp) · [Reviewing the price and deadline](docs/review-en.webp) · [Recovering from a conflict](docs/conflict-en.webp) · [Mobile confirmation](docs/phone.webp)

If a new start becomes unavailable, the studio keeps the original interval until its deadline. Pick another start, or keep the original. If the hold ends during review, **Check available times** opens the calendar again. Making another reservation takes a separate confirmation.

## How it works

- [Studio.java](src/Studio.java) uses Java 21's HTTP server, virtual threads and SQLite through JDBC. The public [portfolio adapter](https://github.com/Ivan-Beneda/portfolio/blob/main/app/api/booking/route.ts) serves the same static client with Cloudflare D1.
- The booking window runs from tomorrow to day 42 in Europe/Bratislava. Normal hours are Tuesday through Sunday from 08:00 to 20:00. The first Tuesday of a month starts at noon, the second Thursday has a break from 14:00 to 18:00 and the last Wednesday is closed. Intervals use an inclusive start and exclusive end. Two, four and eight hour sessions start on a two-hour grid.
- A single guarded insert handles conflicting starts and overlapping durations. An expired row at the same start can be reclaimed. A retry from the same owner returns the original expiry. The browser keeps a 128-bit random claim and its local shoot timings in session storage. Only its SHA-256 digest reaches the database. Availability contains times alone.
- Each new session has its own proof. A change checks the original interval, proof and expiry, then claims the destination and releases the source within one transaction. Resizing at the same start updates the row in place. A conflict leaves the previous interval untouched.
- [StudioTest.java](tests/StudioTest.java) launches 24 clients competing for overlapping sessions and 24 existing owners competing for one destination. Checks also cover a move competing with new holds, simultaneous edits from two tabs, midnight, invalid calendar days, neighbouring sessions, persistence, release, owner mismatches and expiry.

## Run locally

Use a JDK 21 or newer. The first run downloads a pinned, SHA-256 checked [SQLite JDBC](https://github.com/xerial/sqlite-jdbc) driver from Maven Central. Run these commands from the repository root in PowerShell.

```powershell
./run.ps1 test
./run.ps1 serve
```

On Linux with curl and sha256sum run `sh run.sh test` and `sh run.sh`. Open [English](http://127.0.0.1:8181/) or [Slovak](http://127.0.0.1:8181/?lang=sk). The service binds to loopback. Local holds use `data/studio.db`, separate from the hosted demo.

## Interface

`GET /api/booking` returns the studio date, server time in seconds, number of bookable days, occupied intervals and date-specific closures. The client sends booking, lookup, move, recovery and cancellation forms to the same endpoint using POST. See [the form encoder](web/app.js) for the request order and required header. No claim is placed in the URL. The client keeps setup and pack-down timings local. A check or cancellation matches the date, start, duration and owner. If a valid hold spans midnight the owner can still inspect or release it. New bookings and the availability list always start tomorrow.

## Design notes and checks

The studio and its equipment, prices, timings and ten-minute demo policy are fictional. [Daylight Studio Bratislava’s FAQ](https://daylightstudio.sk/najcastejsie-otazky-pred-prenajmom-fotoatelieru.html) explains why setting up lights affects the length of a rental. [Plum Studios](https://www.plumstudios.co.uk/studio) includes setup and pack-down in the hired time. That distinction drives the three intervals in this demo. The original references below were checked on 18 December 2026. The day sheet, editing workflow and transaction references are documented in the [28 December update](docs/verification.md).

- [W3C’s date picker example](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/examples/datepicker-dialog/) informed the arrow, Home and End shortcuts. Dvorná uses inline buttons. In the compact week, arrows select a free day. In the expanded range, arrows move focus and Enter selects. Weekends use four columns. A refresh retains the original start when a competing reservation makes it unavailable. The user must choose a new time explicitly.
- [RFC 5545](https://www.rfc-editor.org/rfc/rfc5545.html) sections 3.1, 3.6.1 and 3.8.2.7 inform the UTF-8 line folds, exclusive end and transparent calendar event. The file uses UTC instants calculated for the chosen day in Bratislava. The shoot breakdown stays in local wall time inside the description. The demo reminder stays in a calendar after the hold expires.
- The [pure calculations](web/booking.js) and [booking tests](tests/booking.test.mjs) cover interval combinations, clock changes, full weeks, year boundaries, calendar output and every offered setup and pack-down combination.
- The [browser checks](tests/browser.mjs) launch an isolated Java server on a random loopback port and use temporary SQLite storage. They exercise both languages, keyboard focus, a real HTTP 409, a lost response, an uncertain cancellation, refresh recovery, a private iCalendar download and one-page A4 output. No live venue or public API participates.

For the additional tests, run the Java test command first so the compiled classes are available. Node.js 24 runs the pure tests. The browser suite also needs Playwright, axe-core and a local Chromium browser. With these packages resolvable by Node, use the commands below. Set `CHANNEL=msedge` when testing Microsoft Edge.

```sh
node --test tests/*.test.mjs
node --test tests/contention.mjs
node --test tests/browser.mjs
```

The 18 December baseline passed 36 Java checks, six calculation tests and eight Edge scenarios. On 28 December 2026, the expanded suite passed 192 Java checks, ten calculation tests and thirteen Edge scenarios. The browser suite ran 25 automated axe checks at widths from 288 to 1440 pixels. Both languages of the A4 print sheet were rendered and inspected. Automated checks only cover the states exercised.

The [29 December 2026 checks](docs/review.md) also cover a full ten-minute expiry, simultaneous changes and the public portfolio route running locally in Miniflare. Both fixtures start on fresh loopback ports.

## Scope

The studio, rate card and reservations are fictional. There is no checkout, contact form or client directory. Expired rows remain in storage until superseded. The public day sheet contains times and closures only. A reminder already imported into another calendar must be replaced manually after an edit or release. The anonymous workflow is for a short demonstration. Public use by a real venue would require staff controls, retention rules, abuse controls and a confirmed booking lifecycle. The illustrative studio image was generated for this example. [IBM Plex](web/fonts/LICENSE.txt) is supplied under the SIL Open Font License.

Part of Ivan Beneda’s December 2026 portfolio, developed with AI assistance.
