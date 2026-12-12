# Dvorná

A working booking site for an imaginary daylight studio in Bratislava. Choose a session, check the floor plan, reserve a slot and export a calendar reminder.

[Open the demo](https://ivan-beneda.vezen.chatgpt.site/?p=dvorna&lang=en) · [Slovenská verzia](https://ivan-beneda.vezen.chatgpt.site/?p=dvorna) · [Portfolio source](https://github.com/Ivan-Beneda/portfolio)

![A photography studio website with real-time availability and exclusive reservations](docs/preview.webp)

## Try it

1. Run the server or open the hosted demo in two independent browser sessions.
2. Select the same four-hour interval in both. Reserve on the first screen and try the other before refreshing.
3. Only one reservation succeeds. Its owner can save a clearly labelled demo calendar entry, refresh the page or release the slot. The hold expires after ten minutes even if the tab closes.

## How it works

- [Studio.java](src/Studio.java) uses Java 21's HTTP server, virtual threads and SQLite through JDBC. The public [portfolio adapter](https://github.com/Ivan-Beneda/portfolio/blob/main/app/api/booking/route.ts) serves the same static client with Cloudflare D1.
- The booking window runs from tomorrow to day 42 in Europe/Bratislava. The studio opens Tuesday through Sunday from 08:00 to 20:00. Intervals use an inclusive start and exclusive end. Two, four and eight hour sessions start on a two-hour grid.
- A single guarded insert handles conflicting starts and overlapping durations. An expired row at the same start can be reclaimed. A retry from the same owner returns the original expiry. The browser keeps a 128-bit random claim in session storage. Only its SHA-256 digest reaches the database. Availability contains times alone.
- [StudioTest.java](tests/StudioTest.java) launches 24 competing clients against a temporary SQLite file. Other checks cover midnight, invalid calendar days, adjacent and overlapping sessions, persistence, release, owner mismatches and expiry.

## Run locally

Use a JDK 21 or newer. The first run downloads a pinned, SHA-256 checked [SQLite JDBC](https://github.com/xerial/sqlite-jdbc) driver from Maven Central. Run these commands from the repository root in PowerShell.

```powershell
./run.ps1 test
./run.ps1 serve
```

On Linux with curl and sha256sum run `sh run.sh test` and `sh run.sh`. Open [English](http://127.0.0.1:8181/) or [Slovak](http://127.0.0.1:8181/?lang=sk). The service binds to loopback. Local holds use `data/studio.db`, separate from the hosted demo.

## Interface

`GET /api/booking` returns the studio date, server time in seconds, number of bookable days and occupied intervals. The client sends booking, lookup and cancellation forms to the same endpoint using POST. See [the form encoder](web/app.js) for the request order and required header. No claim is placed in the URL.

## Scope

The studio, rate card and reservations are fictional. There is no checkout, contact form or client directory. Old rows remain in the local database until superseded. The anonymous workflow is for a short demonstration. Public use by a real venue would require staff controls, retention rules, abuse controls and a confirmed booking lifecycle. The illustrative studio image was generated for this example. [IBM Plex](web/fonts/LICENSE.txt) is supplied under the SIL Open Font License.

Part of Ivan Beneda’s December 2026 portfolio, developed with AI assistance.
