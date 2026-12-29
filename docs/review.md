# Changing a ten-minute studio hold

29 December 2026 · [Slovenský návod](guide-sk.md) · [Existing HTTP contract and transaction](verification.md)

![Before saving, the four-hour and eight-hour sessions appear together with the €76 difference and the original countdown](review-en.webp)

## What happens at the decision

Take a free morning with no closure. Reserve 10:00–14:00, then choose eight hours starting at 08:00. Both dates, intervals and prices appear above the two actions. The original costs €108 and the proposal costs €184. A shorter two-hour session instead saves €44. Changing only the date or start leaves the price unchanged.

A reading of 02:15 means the original hold expires in two minutes and fifteen seconds. **Keep original** exits the edit without a write. **Save change** sends the selected interval and original expiry. The server still has to accept the change. The clocks use the server's whole-second time and local elapsed time between refreshes. The display is an estimate, subject to network delay and browser throttling.

- **New interval unavailable.** Another visitor can book 08:00–10:00 while the first visitor is reviewing 08:00–16:00. A conflict keeps 10:00–14:00 until the original expiry. The nearest available alternative requires a separate confirmation. The unchanged interval has its own action.
- **Request interrupted.** The app checks the original interval, then looks for the result using its private proof and expiry if necessary. A failed transfer that leaves the original intact can be retried. When the result is unknown, refresh in the same tab before trying again.
- **Hold ended.** Previously, waiting through expiry could leave focus on a button that now created a fresh booking. Reproduced in Edge on the [prior revision](https://github.com/Ivan-Beneda/dvorna/tree/8cb779a46136ca403327cd4926697de16df3956e). Now the action is hidden and disabled. A focused review moves to the expired heading. **Check available times** reopens the calendar without taking a hold. Enter alone on the heading creates nothing.

[Slovak review](review-sk.webp) · [Phone layout](review-phone-sk.webp) · [Conflict](conflict-en.webp) · [Expired hold](expired-sk.webp)

## Reproduction on a local copy

Use JDK 21, Node 24, a locally installed Chromium browser and resolvable Playwright and axe-core packages. The first Java run fetches the pinned JDBC driver if absent. These examples use PowerShell in a new terminal at the project root.

```powershell
./run.ps1 test
$env:CHANNEL = 'msedge'
node --test tests/*.test.mjs
node --test tests/contention.mjs
$env:DVORNA_WAIT = '1'
node --test tests/browser.mjs
```

The last command takes about eleven minutes with the real expiry check. Omit the wait variable for the shorter suite. The [HTTP races](../tests/contention.mjs) and [browser suite](../tests/browser.mjs) each launch their own new local server. To use the optional D1 fixture in the same terminal, make Miniflare available and place a trusted local checkout of the [tested portfolio revision](https://github.com/Ivan-Beneda/portfolio/tree/7b9dd852d472beffcc178cb3158b06c5492593f4) in a sibling folder called `portfolio`.

```powershell
$env:DVORNA_PORTFOLIO = (Resolve-Path ../portfolio).Path
node --test tests/contention.mjs
node --test tests/browser.mjs
node --test ../portfolio/tests/booking.test.mjs
```

The [D1 launcher](../tests/d1.mjs) reads the booking route, its calculation module and the existing studio migration only. It checks the migration against [schema.sql](../schema.sql) and loads the client from this project. It uses an isolated local database, rejects outbound Worker requests and needs no hosted settings or tokens. The current Node type-stripping API may print an experimental warning. On Windows, set `DVORNA_TEMP` to a short writable test directory if the default temporary path is too long. Each D1 run leaves its own `dv-` fixture folder there.

## Observed results

| Local run on Windows | Outcome |
| --- | --- |
| Microsoft OpenJDK 21.0.13.1 and SQLite JDBC 3.51.1.0 | 192 existing checks passed |
| Node 24.22.3 | 12 calculations and 7 portfolio adapter tests passed |
| HTTP on Java | 167 requests, three races with 24 clients each and one race with two tabs |
| HTTP on Miniflare 4.20260515.0 | 166 requests, the same four races |
| Browser on Java | 25 scenarios and 36 automated axe scans passed |
| Browser on local D1 | 25 scenarios and 36 automated axe scans passed |

The first race allowed one overlapping booking. In the second, one of 24 owners moved and the other 23 kept their original slots. The third put one mover against 23 new bookings. A fresh booking won on Java in this run and the mover won on local D1. The extra request on Java released the additional live slot. Either winner is permitted. The two-tab race accepted one destination. Each suite ended with an empty list of held sessions.

The browser suite tested prices going up, down and staying the same, switching dates, two clients, a release in another tab, offline recovery, two-column comparisons, real focus, keyboard, touch emulation and forced colours. The selected fixtures used Edge 159.0.4402.78, Playwright 1.66.0 and axe-core 4.14.1 at widths from 288 through 1440 CSS pixels. The Windows application is served by Java. A separate start of `Studio.main` on two successive random loopback ports confirmed that a moved hold, with its original expiry, survived restart and could then be released.

The server continues to enforce the existing ten-minute deadline. Only one timer is exposed in the active review. Its seconds are outside live regions. The accessible description of the save action includes both times, the difference and the deadline rule. The foreground expiry test observed one warning in the final minute and one in the last twenty seconds. Background tabs may miss a threshold. The test inspected the Chromium accessibility tree and live-region mutations. It did not use a physical phone or listen to a screen reader. No conformance, network load or production availability certification is implied. The demo has no option to extend the hold. A real venue would need to review time-limit accommodations.

## Sources and production

References reviewed on 29 December 2026.

- [GOV.UK check answers](https://design-system.service.gov.uk/patterns/check-answers/) informed the final comparison and reversible choice.
- [WAI-ARIA timer](https://www.w3.org/TR/wai-aria-1.2/#timer), [status messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html), [focus visibility](https://www.w3.org/WAI/WCAG22/Understanding/focus-not-obscured-minimum.html) and [time limits](https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable.html) informed the announcement and expiry tests.
- [High Resolution Time](https://www.w3.org/TR/hr-time-3/#sec-monotonic-clock) informed elapsed-time sampling. [SQLite transactions](https://sqlite.org/lang_transaction.html), [D1 batches](https://developers.cloudflare.com/d1/worker-api/d1-database/) and [local D1 testing](https://developers.cloudflare.com/workers/testing/miniflare/storage/d1/) informed the two independent fixtures.

All new screenshots show the running client with invented bookings. The original generated illustration and [IBM Plex under SIL OFL](../web/fonts/LICENSE.txt) remain in place. AI assistance covered implementation, interface design, tests and documentation.
