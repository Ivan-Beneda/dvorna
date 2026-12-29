// Wall-clock arithmetic for a single Bratislava space. Hours are integers,
// plan boundaries below are minutes from midnight. No browser time zone input.
export const zone = 'Europe/Bratislava';
export const prices = { 2: 64, 4: 108, 8: 184 };
export const durations = [2, 4, 8];
export const choices = [8, 10, 12, 14, 16, 18];
export const setupMinutes = [15, 30, 45, 60];
export const wrapMinutes = [15, 30, 45];
export const date = (day, offset = 0) =>
  new Date(Date.parse(day + 'T12:00:00Z') + offset * 86400000);
export const shift = (day, offset) => date(day, offset).toISOString().slice(0, 10);
export const minutes = (m) =>
  String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
export const clock = (hour) => minutes(hour * 60);
export const span = (start, hours) => clock(start) + ' – ' + clock(start + hours);
export const starts = (hours) => choices.filter((s) => s + hours <= 20);
export const closed = (day) => date(day).getUTCDay() === 1;
export const asWeek = (opening, day) =>
  Math.floor((date(day) - date(opening.today, 1)) / (7 * 86400000));
export const inside = (opening, day) =>
  day > opening.today && day <= shift(opening.today, opening.days);

export const sameSlot = (a, b) =>
  !!a && !!b && a.day === b.day && a.start === b.start && a.hours === b.hours;

export function validSlot(slot) {
  return (
    !!slot &&
    typeof slot.day === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(slot.day) &&
    Number.isFinite(+date(slot.day)) &&
    shift(slot.day, 0) === slot.day &&
    !closed(slot.day) &&
    durations.includes(slot.hours) &&
    starts(slot.hours).includes(slot.start)
  );
}

export function validCalendar(data) {
  if (
    !data || data.days !== 42 || !Number.isSafeInteger(data.now) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(data.today) || !Number.isFinite(+date(data.today)) ||
    shift(data.today, 0) !== data.today || !Array.isArray(data.busy) ||
    !data.busy.every((r) =>
      Array.isArray(r) && r.length === 3 && inside(data, r[0]) &&
      validSlot({ day: r[0], start: r[1], hours: r[2] }))
  ) return false;
  // A deployment may briefly serve the previous read-only calendar format.
  if (data.exceptions === undefined) return true;
  return Array.isArray(data.exceptions) && data.exceptions.every((r) =>
    Array.isArray(r) && r.length === 4 &&
    typeof r[0] === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r[0]) &&
    Number.isFinite(+date(r[0])) && shift(r[0], 0) === r[0] && inside(data, r[0]) &&
    choices.includes(r[1]) && Number.isInteger(r[2]) && r[2] > 0 && r[2] % 2 === 0 &&
    r[1] + r[2] <= 20 && ['equipment', 'backdrop', 'service'].includes(r[3]));
}

const clash = (a, length, b, span) => a < b + span && b < a + length;
// A change keeps the same absolute server deadline, including after reload.
// Bind the integer server epoch to a monotonic browser sample, not the device's time zone.
export function remainingSeconds(until, serverNow, elapsedMs) {
  return Math.max(0, Math.ceil(until - serverNow - Math.max(0, elapsedMs) / 1000));
}

export function remainingText(seconds) {
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}

export function rateChange(from, to) {
  return prices[to.hours] - prices[from.hours];
}

const sameRow = (slot, d, s, h) =>
  slot && slot.day === d && slot.start === s && slot.hours === h;

export function pause(opening, day, start = 8, hours = 12) {
  return opening?.exceptions?.find(([d, a, h]) =>
    d === day && clash(start, hours, a, h));
}

export function available(opening, day, hours, mine = null) {
  if (!day || !opening || !inside(opening, day) || closed(day) || !durations.includes(hours))
    return [];
  return starts(hours).filter((s) =>
    !pause(opening, day, s, hours) &&
    !opening.busy.some(([d, a, h]) =>
      day === d && !sameRow(mine, d, a, h) && clash(s, hours, a, h)));
}

// Six two-hour sections describe actual occupancy. Choosing a start previews
// a range without turning it into a hold. A move may overlap the original.
export function daySheet(opening, day, mine = null, preview = null) {
  if (!day || !opening) return [];
  return choices.map((start) => {
    const stop = pause(opening, day, start, 2);
    const busy = opening.busy.some(([d, a, h]) => day === d && clash(start, 2, a, h));
    const own = mine?.day === day && clash(start, 2, mine.start, mine.hours);
    const selected = preview?.day === day && clash(start, 2, preview.start, preview.hours);
    const state = own ? 'mine' : stop ? 'pause' : closed(day) ? 'closed' : busy ? 'busy' : 'free';
    return { start, state, selected, reason: stop?.[3] };
  });
}

// The public diary permits looking at a closed or fully booked day without
// touching the booking selection. Adjacent occupied intervals retain edges.
export function dayRuns(opening, day, mine = null) {
  const periods = daySheet(opening, day, mine);
  const runs = [];
  for (const { start, state, reason } of periods) {
    const previous = runs.at(-1);
    const boundary = state === 'busy' && opening.busy.some(([d, s]) => d === day && s === start);
    if (!boundary && previous?.state === state && previous.reason === reason) previous.hours += 2;
    else runs.push({ start, hours: 2, state, reason });
  }
  return runs;
}

// An expired selection is never silently replaced. Offer a nearby start on
// the same date, and a later day at the same hour if one is available.
export function alternatives(opening, day, start, hours, mine = null) {
  // Keeping the existing reservation has a dedicated action. Never list
  // the unchanged interval as an alternative that cannot be confirmed.
  const choicesFor = (d) => available(opening, d, hours, mine)
    .filter((s) => !sameRow(mine, d, s, hours));
  const local = choicesFor(day)
    .filter((s) => s !== start)
    .sort((a, b) => Math.abs(a - start) - Math.abs(b - start) || b - a);
  const options = local.length ? [{ day, start: local[0] }] : [];
  let next, previous;
  for (let i = 1; i <= opening.days; i++) {
    const other = shift(opening.today, i);
    if (other === day) continue;
    const free = choicesFor(other);
    if (!free.length) continue;
    if (other > day) {
      next ??= { day: other, start: free[0] };
      if (free.includes(start)) return [...options, { day: other, start }];
    } else {
      previous = { day: other, start: free.includes(start) ? start : free.at(-1) };
    }
  }
  if (next || previous) options.push(next || previous);
  return options;
}

export function plan({ start, hours, setup = 15, wrap = 15 }) {
  if (
    !durations.includes(hours) ||
    !starts(hours).includes(start) ||
    !setupMinutes.includes(setup) ||
    !wrapMinutes.includes(wrap)
  ) {
    throw new RangeError('Outside the studio schedule');
  }
  const first = start * 60;
  const last = first + hours * 60;
  const bounds = [first, first + setup, last - wrap, last];
  return bounds.slice(0, -1).map((from, i) => ({
    from,
    to: bounds[i + 1],
    duration: bounds[i + 1] - from,
  }));
}

const stamp = (d) => d.toISOString().replaceAll('-', '').replaceAll(':', '').replace('.000', '');
export function utcTime(day, hour) {
  // Both offsets are stable during studio hours, including transition Sundays.
  const instant = date(day);
  instant.setUTCHours(hour);
  const wallHour = Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      hour: 'numeric',
      hourCycle: 'h23',
    }).format(instant)
  );
  instant.setUTCHours(hour - (wallHour - hour));
  return stamp(instant);
}

// RFC 5545 §3.1 counts octets, including the continuation space. Never
// split a multibyte character between two physical lines.
export function foldLine(value) {
  const encoder = new TextEncoder();
  let folded = '';
  let used = 0;
  for (const scalar of value) {
    const size = encoder.encode(scalar).length;
    if (used + size > 75) {
      folded += '\r\n ';
      used = 1;
    }
    folded += scalar;
    used += size;
  }
  return folded;
}

export function calendar(item, sk, now = new Date()) {
  const { day, start, hours } = item;
  const names = sk ? ['Príprava', 'Fotenie', 'Upratanie'] : ['Setup', 'Shoot', 'Pack down'];
  const phases = plan(item).map(
    ({ from, to }, i) => minutes(from) + '–' + minutes(to) + ' ' + names[i]
  );
  const intro = sk
    ? 'Plán fotenia vo fiktívnom ateliéri. Časy v Bratislave.'
    : 'Practice plan for a fictional studio. Bratislava time.';
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Dvorna//Studio demo//EN',
    'BEGIN:VEVENT',
    'UID:dvorna-demo-' + day + '-' + start + '-' + hours + '@dvorna.invalid',
    'DTSTAMP:' + stamp(now),
    'DTSTART:' + utcTime(day, start),
    'DTEND:' + utcTime(day, start + hours),
    'TRANSP:TRANSPARENT',
    'SUMMARY:Dvorná / DEMO',
    'DESCRIPTION:' + [intro, ...phases].join('\\n'),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(foldLine)
    .join('\r\n');
}
