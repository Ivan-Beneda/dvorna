import assert from 'node:assert/strict';
import test from 'node:test';
import {
  alternatives,
  asWeek,
  available,
  calendar,
  daySheet,
  dayRuns,
  durations,
  rateChange,
  remainingSeconds,
  remainingText,
  sameSlot,
  pause,
  validSlot,
  validCalendar,
  foldLine,
  inside,
  plan,
  setupMinutes,
  shift,
  starts,
  utcTime,
  wrapMinutes,
} from '../web/booking.js';

const opening = { today: '2026-12-18', busy: [], days: 42 };
const day = '2026-12-19';

test('42 local calendar days, including the New Year, excluding today and Mondays', () => {
  assert.equal(inside(opening, opening.today), false);
  assert.equal(inside(opening, '2027-01-29'), true);
  assert.equal(inside(opening, '2027-01-30'), false);
  assert.equal(asWeek(opening, '2027-01-29'), 5);
  assert.equal(shift('2026-03-29', 1), '2026-03-30');
  assert.equal(shift('2026-10-25', -1), '2026-10-24');
  assert.deepEqual(available(opening, '2026-12-21', 2), []);
  assert.deepEqual(available(opening, '2027-01-30', 2), []);
  assert.deepEqual(available(opening, day, 8), [8, 10, 12]);
});

test('half-open intervals agree with every pair of durations and start times', () => {
  for (const booked of durations)
    for (const a of starts(booked)) {
      const view = { ...opening, busy: [[day, a, booked]] };
      for (const hours of durations)
        for (const start of starts(hours)) {
          const expected = start >= a + booked || start + hours <= a;
          assert.equal(available(view, day, hours).includes(start), expected);
        }
    }
});

test('conflicts offer a same-day alternative and the same hour on a later day', () => {
  const view = {
    ...opening,
    busy: [
      [day, 10, 4],
      ['2026-12-20', 8, 8],
    ],
  };
  assert.deepEqual(alternatives(view, day, 10, 4), [
    { day, start: 14 },
    { day: '2026-12-22', start: 10 },
  ]);
  assert.deepEqual(alternatives(view, day, 10, 2)[0], { day, start: 8 });
  const blocked = Array.from({ length: 42 }, (_, i) => [shift(opening.today, i + 1), 10, 8]);
  assert.deepEqual(alternatives({ ...opening, busy: blocked }, day, 10, 8), []);
  assert.deepEqual(alternatives({ ...opening, busy: blocked.slice(1) }, '2027-01-29', 10, 8), [
    { day, start: 10 },
  ]);
});

test('all supported schedules fit the chosen session including setup and pack down', () => {
  for (const hours of durations)
    for (const start of starts(hours)) {
      for (const setup of setupMinutes)
        for (const wrap of wrapMinutes) {
          const [a, b, c] = plan({ hours, start, setup, wrap });
          assert.equal(a.from, start * 60);
          assert.equal(a.to, b.from);
          assert.equal(b.to, c.from);
          assert.equal(c.to, (start + hours) * 60);
          assert.equal(a.duration + b.duration + c.duration, hours * 60);
          assert.ok(b.duration >= 15);
        }
    }
  assert.throws(() => plan({ hours: 2, start: 8, setup: 90 }), RangeError);
  assert.throws(() => plan({ hours: 8, start: 14 }), RangeError);
});

test('iCalendar exports use Bratislava offsets on both clock-change Sundays', () => {
  assert.equal(utcTime('2026-03-28', 8), '20260328T070000Z');
  assert.equal(utcTime('2026-03-29', 8), '20260329T060000Z');
  assert.equal(utcTime('2026-10-24', 20), '20261024T180000Z');
  assert.equal(utcTime('2026-10-25', 20), '20261025T190000Z');
});

test('folded UTF-8 lines and a transparent reminder without the claim or expiry', () => {
  const secret = 'a'.repeat(32);
  const event = calendar(
    { day, start: 10, hours: 4, setup: 45, wrap: 30, code: secret, until: 12345678 },
    true,
    new Date('2026-12-18T10:55:01Z')
  );
  const unfolded = event.replace(/\r\n /g, '');
  assert.match(event, /DTSTAMP:20261218T105501Z/);
  assert.match(event, /DTSTART:20261219T090000Z/);
  assert.match(event, /DTEND:20261219T130000Z/);
  assert.match(event, /TRANSP:TRANSPARENT/);
  assert.match(unfolded, /10:45–13:30 Fotenie/);
  assert.ok(event.endsWith('END:VCALENDAR\r\n'));
  assert.ok(!event.includes(secret) && !event.includes('12345678'));
  for (const line of event.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
  const long = 'Táto položka obsahuje diakritiku aj znak 🎞.'.repeat(12);
  const folded = foldLine(long);
  for (const line of folded.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75);
  assert.equal(folded.replace(/\r\n /g, ''), long);
});

test('only an exact original can be reused by an edit and exceptions cannot be bypassed', () => {
  const view = { ...opening, busy: [[day, 10, 4], [day, 16, 2]],
    exceptions: [[day, 8, 2, 'equipment']] };
  const mine = { day, start: 10, hours: 4 };
  assert.deepEqual(available(view, day, 4), []);
  assert.deepEqual(available(view, day, 4, mine), [10, 12]);
  assert.deepEqual(available(view, day, 4, { ...mine, hours: 2 }), []);
  assert.deepEqual(available(view, day, 4, { ...mine, start: 8 }), []);
  assert.deepEqual(available(view, day, 4, { ...mine, day: '2026-12-20' }), []);
  assert.deepEqual(alternatives(view, day, 14, 4, mine)[0], { day, start: 12 });
  assert.equal(pause(view, day, 10, 4), undefined);
  assert.equal(pause(view, day, 8, 2)[3], 'equipment');
  assert.equal(sameSlot(mine, { ...mine, setup: 30 }), true);
  assert.equal(sameSlot(mine, { ...mine, hours: 8 }), false);
  assert.deepEqual(daySheet(view, day, mine, { day, start: 12, hours: 4 })
    .map(({ state, selected }) => [state, selected]), [
    ['pause', false], ['mine', false], ['mine', true],
    ['free', true], ['busy', false], ['free', false],
  ]);
  assert.equal(daySheet(view, '2026-12-21').filter((s) => s.state === 'closed').length, 6);
  assert.deepEqual(daySheet(null, day), []);
});

test('each length and edit matches a two-hour occupancy model and respects every pause', () => {
  for (const [a, len] of [[8, 4], [14, 4], [8, 12]]) {
    for (const hours of durations) for (const own of durations) for (const start of starts(own)) {
      const mine = {day, start, hours: own};
      const view = { ...opening, busy: [[day, start, own]], exceptions: [[day, a, len, 'service']] };
      const clear = starts(hours).filter((s) => s >= a + len || s + hours <= a);
      assert.deepEqual(available(view, day, hours, mine), clear);
      const full = clear.filter((s) => s >= start + own || s + hours <= start);
      assert.deepEqual(available(view, day, hours), full);
    }
  }
});

test('malformed dates, intervals and closures are rejected; original read format still works', () => {
  const open = { ...opening, now: 1797606000 };
  assert.ok(validCalendar(open));
  assert.ok(validCalendar({ ...open, exceptions: [[day, 8, 12, 'service']] }));
  for (const bad of [null, 0, 'bad', '2026-12-21', '2026-02-31', '2026-12-36'])
    assert.equal(validSlot({day: bad, start:8, hours:2}), false);
  for (const bad of [null, {today:'invalid'}, {busy:[null]}, {busy:[[day,10,7]]},
    {busy:[['2026-12-18',10,2]]}, {busy:[[day,8,2,'extra']]},
    {exceptions:[[day,9,4,'service']]}, {exceptions:[[day,8,12,'other']]},
    {exceptions:[[day,18,4,'equipment']]}, {days:41}]) {
    assert.equal(validCalendar(bad === null ? bad : {...open, ...bad}), false);
  }
});

test('the public diary covers 12 hours on open, full, blocked, partial and closed dates', () => {
  const view = { ...opening, busy: [[day, 10, 4], [day, 14, 2]],
    exceptions: [[day, 8, 2, 'equipment']] };
  const brief = (rows) => rows.map(({state,start,hours}) => [state,start,hours]);
  assert.deepEqual(brief(dayRuns(view, day)), [
    ['pause', 8, 2], ['busy', 10, 4], ['busy', 14, 2], ['free', 16, 4],
  ]);
  assert.deepEqual(brief(dayRuns(view, day, {day, start:14, hours:2})), [
    ['pause', 8, 2], ['busy', 10, 4], ['mine', 14, 2], ['free', 16, 4],
  ]);
  assert.deepEqual(brief(dayRuns(view, '2026-12-21')), [['closed',8,12]]);
  assert.deepEqual(brief(dayRuns(view, '2026-12-20')), [['free',8,12]]);
  assert.deepEqual(brief(dayRuns({ ...opening, busy:[[day,8,4],[day,12,8]] }, day)), [
    ['busy',8,4], ['busy',12,8],
  ]);
  assert.deepEqual(brief(dayRuns({ ...opening, exceptions:[[day,8,12,'service']] }, day)), [
    ['pause',8,12],
  ]);
});

test('review compares the proposed rate to the original and never restarts the counter', () => {
  const values = { 2: 64, 4: 108, 8: 184 };
  for (const hours of durations) {
    for (const next of durations) {
      assert.equal(rateChange({ hours }, { hours: next }), values[next] - values[hours]);
    }
  }
  assert.equal(remainingText(remainingSeconds(1600, 1000, 0)), '10:00');
  assert.equal(remainingText(remainingSeconds(1600, 1000, 465000)), '02:15');
  assert.equal(remainingText(remainingSeconds(1600, 1460, 5000)), '02:15');
  assert.equal(remainingText(remainingSeconds(1600, 1460, 139999)), '00:01');
  assert.equal(remainingText(remainingSeconds(1600, 1460, 140000)), '00:00');
  assert.equal(remainingText(remainingSeconds(1600, 1700, 0)), '00:00');
});

test('nearby alternatives never route a customer back to an unchanged hold', () => {
  const mine = { day, start: 10, hours: 4 };
  const sameDay = { ...opening, busy: [[day, 10, 4], [day, 14, 2]] };
  // The unavailable 12:00 start would otherwise suggest an unchanged 10:00.
  assert.deepEqual(alternatives(sameDay, day, 12, 4, mine)[0], { day, start: 16 });
  const nextDay = shift(day, 1);
  const next = { ...opening, busy: [[day, 10, 4], [nextDay, 10, 4]] };
  const other = { day: nextDay, start: 10, hours: 4 };
  for (const choice of alternatives(next, day, 10, 4, other)) {
    assert.ok(!sameSlot(other, { ...choice, hours: 4 }));
  }
});
