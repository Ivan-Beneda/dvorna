import assert from 'node:assert/strict';
import test from 'node:test';
import {
  alternatives,
  asWeek,
  available,
  calendar,
  durations,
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
