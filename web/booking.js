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

export function available(opening, day, hours) {
  if (!day || !opening || !inside(opening, day) || closed(day)) return [];
  return starts(hours).filter(
    (s) => !opening.busy.some(([date, a, b]) => date === day && s < a + b && s + hours > a)
  );
}

// An expired selection is never silently replaced. Offer a nearby start on
// the same date, and a later day at the same hour if one is available.
export function alternatives(opening, day, start, hours) {
  const local = available(opening, day, hours)
    .filter((s) => s !== start)
    .sort((a, b) => Math.abs(a - start) - Math.abs(b - start) || b - a);
  const options = local.length ? [{ day, start: local[0] }] : [];
  let next, previous;
  for (let i = 1; i <= opening.days; i++) {
    const other = shift(opening.today, i);
    if (other === day) continue;
    const free = available(opening, other, hours);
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
