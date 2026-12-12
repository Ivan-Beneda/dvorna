const $ = (s) => document.querySelector(s);
const sk = new URLSearchParams(location.search).get('lang') === 'sk';
const t = (a, b) => (sk ? a : b);
const loc = t('sk-SK', 'en-GB');
document.documentElement.lang = t('sk', 'en');
const date = (v, days = 0) => new Date(Date.parse(v + 'T12:00:00Z') + days * 86400000);
const iso = (d) => d.toISOString().slice(0, 10);
const show = (d, options) => date(d).toLocaleDateString(loc, { ...options, timeZone: 'UTC' });
const clock = (h) => String(h).padStart(2, '0') + ':00';
const span = (start, hours) => clock(start) + ' – ' + clock(start + hours);
const prices = { 2: 64, 4: 108, 8: 184 };
const choices = [8, 10, 12, 14, 16, 18],
  durations = [2, 4, 8];
const hoursText = (h) => (sk ? h + (h === 8 ? ' hodín' : ' hodiny') : h + ' hours');
const days = ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'];
const key = 'dv.own.1';
const long = (d) => show(d, { weekday: 'long', day: 'numeric', month: 'long' });
const endpoint = '/api/booking';
const room = t('Ateliér s denným svetlom', 'Daylight studio');
const symbol =
  '<svg class="symbol" viewBox="0 0 42 46" aria-hidden="true"><path d="M2 44V22C2 -3 40 -3 40 22V44Z M21 4V44 M2 23H40 M5.5 11.6L21 23 36.5 11.6" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>';
$('#app').innerHTML = `
<header>${symbol}<h1>Dvorná</h1><p>${room}<br>Bratislava, SK</p>
<button id="about">${t('O priestore', 'The space')} <span>↘</span></button>
<small>${t('UKÁŽKOVÝ WEB', 'DEMO SITE')}</small></header>
<div class="layout">
<figure>
<div id="space"><img src="./images/studio.webp" alt="${t('Modrá stolička a svetlo z oblúkových okien v ateliéri', 'Blue chair and light from the arched studio windows')}" width="1536" height="1024" fetchpriority="high">
<svg id="plan" viewBox="0 0 560 460" hidden aria-label="${t('Pôdorys ateliéru', 'Studio floor plan')}" role="img">
<g stroke="currentColor" fill="none" stroke-width="2">
<path stroke-width="6" d="M86 96H484V370H437M364 370H86V322M86 278V242M86 201V159M86 121V96Z"/>
<path d="M86 96V370M364 370V297Q437 296 437 370M304 98V141H482M304 141H245M195 141H86M175 321H430M175 301H430"/>
<path stroke-dasharray="4 7" d="M86 53H484 M86 39V80 M484 39V80 M50 96V370 M32 96H70M32 370H70"/>
<path stroke-width="4" d="M165 339H436"/>
<circle cx="292" cy="248" r="13"/><path d="M288 237L217 199M295 237L367 200"/>
<g fill="currentColor"><circle cx="218" cy="200" r="5"/><circle cx="367" cy="200" r="5"/></g>
</g>
<g fill="currentColor" text-anchor="middle" font-size="17"><text x="281" y="46">9 m</text><text x="39" y="237" transform="rotate(-90 39 237)">6 m</text>
<text x="385" y="125">${t('šatňa', 'changing')}</text><text x="271" y="180">${t('ateliér', 'studio')}</text>
<text x="300" y="318">${t('papierové pozadie', 'paper sweep')}</text>
<text x="402" y="398">${t('vstup', 'entrance')} ↑</text>
<text x="114" y="235" transform="rotate(-90 114 235)">${t('okná', 'windows')}</text></g></svg></div>
<figcaption><span id="caption">${t('01 / Popoludnie pri okne', '01 / Afternoon light')}</span>
<button id="switch">${t('Pôdorys', 'Floor plan')} ↗</button></figcaption>
</figure>
<section class="book">
<div id="choose"><h2>${t('Rezervácia', 'Book a session')}</h2>
<div class="duration" role="group" aria-label="${t('Trvanie', 'Duration')}">${durations.map((h) => '<button data-h="' + h + '">' + hoursText(h) + '</button>').join('')}</div>
<div class="week"><h3 id="month"></h3>
<button disabled id="prev" aria-label="${t('Predošlý týždeň', 'Previous week')}">←</button>
<button disabled id="next" aria-label="${t('Ďalší týždeň', 'Next week')}">→</button></div>
<div id="dates"></div>
<div class="selected"><h3 id="selected"></h3><span>CET / CEST</span></div>
<div id="times"></div>
<p class="fine" id="price"></p>
<button class="submit" id="submit" disabled></button>
</div>
<div id="success" hidden><div class="sticker">${symbol} Dvorná</div>
<h2>${t('Termín je váš.', 'Time reserved.')}</h2><p id="receipt"></p>
<p id="expires"></p><button class="submit" id="calendar">${t('Uložiť do kalendára', 'Save to calendar')} ↓</button>
<button id="cancel">${t('Uvoľniť termín', 'Release booking')}</button></div>
<div class="status"><p id="message" role="status">${t('Otváram kalendár…', 'Opening calendar…')}</p><button id="refresh" aria-label="${t('Aktualizovať kalendár', 'Refresh calendar')}">↻</button></div>
</section>
</div>
<details id="details"><summary>${t('V cene prenájmu', 'Included with the space')} <i>+</i></summary>
<div class="amenities">
<article><b>54 m²</b><p>${t('Tri vysoké okná do dvora a samostatná šatňa. Od utorka do nedele medzi 8.00 a 20.00.', 'Three courtyard windows and a private changing room. Tuesday to Sunday from 08:00 to 20:00.')}</p></article>
<article><b>${t('Vybavenie', 'Equipment')}</b><p>${t('Dva statívy, oktabox, odrazová doska a papierové pozadie. Fotoaparát si prineste vlastný.', 'Two light stands, an octabox, a reflector and a paper backdrop. Bring your own camera.')}</p></article>
<article><b>${t('Prenájom', 'Rental')}</b><p>2 h / 64 € &nbsp; · &nbsp; 4 h / 108 € &nbsp; · &nbsp; 8 h / 184 €</p><p>${t('Do času prenájmu rátajte aj prípravu a upratanie.', 'Allow time to set up and clear the space within your slot.')}</p></article>
</div></details>
<footer>${t('Fiktívny ateliér. Skúšobná rezervácia zablokuje čas na 10 minút. Bez platby a osobných údajov.', 'Fictional studio. Demo bookings hold a slot for 10 minutes. No payment or personal details.')}</footer>`;
let active = null,
  opening = null,
  week = 0,
  day = '',
  hours = 2,
  start = 0,
  busy = false,
  online = false,
  offset = 0,
  serial = 0,
  selectedPlan = false;
function note(label, kind = '') {
  $('#message').textContent = label;
  $('#message').dataset.kind = kind;
}
function cache(record) {
  active = record;
  try {
    if (record) sessionStorage.setItem(key, JSON.stringify(record));
    else sessionStorage.removeItem(key);
  } catch {}
}
function restore() {
  try {
    const item = JSON.parse(sessionStorage.getItem(key));
    if (
      item &&
      /^\d{4}-\d{2}-\d{2}$/.test(item.day) &&
      choices.includes(item.start) &&
      durations.includes(item.hours) &&
      /^[a-f0-9]{32}$/.test(item.code)
    )
      return item;
  } catch {}
  return null;
}
function available(d, h = hours) {
  if (!d || date(d).getUTCDay() === 1 || !opening) return [];
  return choices.filter(
    (s) => s + h <= 20 && !opening.busy.some(([date, a, b]) => date === d && s < a + b && s + h > a)
  );
}
function formatDay(i) {
  return iso(date(opening.today, i + 1));
}
function currentWeek() {
  return Array.from({ length: 7 }, (_, i) => formatDay(week * 7 + i));
}
function pickDay() {
  if (!opening) return;
  const list = currentWeek();
  if (!list.includes(day) || !available(day).length)
    day = list.find((d) => available(d).length) || list[0];
  if (!available(day).includes(start)) start = available(day)[0] || 0;
}
function draw() {
  if (!opening) return;
  $('#choose').hidden = !!active;
  $('#success').hidden = !active;
  $('#refresh').disabled = busy;
  if (active) {
    $('#receipt').textContent =
      long(active.day) +
      ' · ' +
      span(active.start, active.hours) +
      ' · ' +
      prices[active.hours] +
      ' €';
    $('#cancel').disabled = busy;
    $('#calendar').disabled = busy;
    countdown();
    return;
  }
  const list = currentWeek(),
    m = (d) => show(d, { month: 'long' });
  $('#month').textContent =
    m(list[0]) +
    (list[0].slice(0, 7) === list[6].slice(0, 7) ? '' : ' / ' + m(list[6])) +
    ' ' +
    list[6].slice(0, 4);
  $('#prev').disabled = !week || busy;
  $('#next').disabled = week >= Math.floor(opening.days / 7) - 1 || busy;
  for (const el of document.querySelectorAll('[data-h]')) {
    el.setAttribute('aria-pressed', String(+el.dataset.h === hours));
    el.disabled = busy;
  }
  $('#dates').replaceChildren();
  for (const d of list) {
    const btn = document.createElement('button'),
      dt = date(d);
    const name = sk ? days[(dt.getUTCDay() + 6) % 7] : show(d, { weekday: 'short' });
    btn.dataset.day = d;
    btn.disabled = busy || !available(d).length;
    btn.setAttribute('aria-pressed', String(day === d && !btn.disabled));
    btn.setAttribute('aria-description', long(d));
    const tag = document.createElement('span');
    tag.textContent = name;
    btn.append(tag, ' ' + dt.getUTCDate());
    btn.onclick = () => {
      day = d;
      start = available(day)[0];
      draw();
      $('#dates [aria-pressed=true]')?.focus({ preventScroll: true });
    };
    $('#dates').append(btn);
  }
  $('#selected').textContent = long(day);
  $('#times').replaceChildren();
  const slots = available(day);
  for (const s of choices.filter((s) => s + hours <= 20)) {
    const btn = document.createElement('button');
    btn.textContent = clock(s);
    btn.dataset.start = s;
    btn.setAttribute('aria-pressed', String(start === s));
    btn.disabled = !slots.includes(s) || busy;
    btn.onclick = () => {
      start = s;
      draw();
      $('#times [aria-pressed=true]')?.focus({ preventScroll: true });
    };
    $('#times').append(btn);
  }
  $('#price').textContent = slots.length
    ? span(start, hours) + '   /   ' + hoursText(hours) + '   ·   ' + prices[hours] + ' €'
    : t('V tomto týždni nie je voľný termín.', 'No available time this week.');
  $('#submit').disabled = !online || busy || !slots.includes(start);
  $('#submit').textContent = busy
    ? t('Čakajte…', 'Please wait…')
    : t('Rezervovať na skúšku', 'Reserve demo slot') + '  ↗';
}
function countdown() {
  if (!active?.until) return;
  const seconds = Math.max(0, Math.ceil(active.until - (Date.now() / 1000 + offset)));
  $('#expires').textContent =
    t('Čas do uvoľnenia', 'Held for') +
    '  ' +
    Math.floor(seconds / 60) +
    ':' +
    String(seconds % 60).padStart(2, '0');
  if (!seconds && !busy) {
    cache(null);
    sync(t('Termín je opäť voľný.', 'Hold expired.'));
  }
}
const messageError = t(
  'Kalendár je nedostupný. Skúste aktualizovať.',
  'Calendar offline. Try refreshing.'
);
async function post(action, item) {
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Studio-Action': '1' };
  const body = new URLSearchParams({
    action,
    day: item.day,
    start: item.start,
    hours: item.hours,
    code: item.code,
  }).toString();
  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body,
    signal: AbortSignal.timeout(8000),
  });
  if (res.status === 409 || res.status === 404 || res.status === 400) return { status: res.status };
  if (!res.ok) throw Error('offline');
  const { until } = await res.json();
  if (!Number.isSafeInteger(until)) throw Error('invalid response');
  return { status: res.status, until };
}
async function sync(message = '') {
  if (busy) return;
  const version = ++serial;
  try {
    const res = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw Error();
    const data = await res.json();
    if (version !== serial) return;
    offset = data.now - Date.now() / 1000;
    opening = data;
    if (active) {
      const keep = await post('check', active);
      if (version !== serial) return;
      if (keep.until) cache({ ...active, until: keep.until });
      else cache(null);
    }
    online = true;
    pickDay();
    note(
      message ||
        (active
          ? t('Termín môžete uvoľniť aj skôr.', 'You can release your slot early.')
          : t('Aktuálne termíny · čas v Bratislave', 'Live availability · Bratislava time'))
    );
  } catch {
    if (version !== serial) return;
    online = false;
    note(messageError, 'error');
  }
  draw();
}
async function change(action) {
  if (busy || !opening) return;
  serial++;
  busy = true;
  draw();
  let item = active || {
    day,
    start,
    hours,
    code: Array.from(crypto.getRandomValues(new Uint8Array(16)))
      .map((x) => x.toString(16).padStart(2, '0'))
      .join(''),
  };
  let message = '';
  try {
    if (action === 'book') {
      try {
        sessionStorage.setItem(key, JSON.stringify(item));
      } catch {}
    }
    let res = await post(action, item);
    if (res.until) {
      cache({ ...item, until: res.until });
    } else {
      cache(null);
      message =
        res.status === 409
          ? t(
              'Termín medzitým obsadili. Vyberte iný čas.',
              'Someone just booked that slot. Pick another time.'
            )
          : res.status === 400
            ? t('Termín je mimo kalendára.', 'This date is outside the calendar.')
            : t('Rezervácia je uvoľnená.', 'Booking released.');
    }
  } catch {
    try {
      const recovered = await post('check', item);
      cache(recovered.until ? { ...item, until: recovered.until } : null);
    } catch {
      online = false;
      note(messageError, 'error');
      busy = false;
      draw();
      return;
    }
  } finally {
    busy = false;
  }
  draw();
  await sync(message);
}
$('#submit').onclick = () => change('book');
$('#cancel').onclick = () => change('cancel');
$('#refresh').onclick = () => {
  active = restore() || active;
  sync();
};
for (const el of document.querySelectorAll('[data-h]'))
  el.onclick = () => {
    hours = Number(el.dataset.h);
    pickDay();
    draw();
  };
$('#prev').onclick = () => {
  week--;
  pickDay();
  draw();
};
$('#next').onclick = () => {
  week++;
  pickDay();
  draw();
};
$('#switch').onclick = () => {
  selectedPlan = !selectedPlan;
  $('#plan').toggleAttribute('hidden', !selectedPlan);
  $('#space img').hidden = selectedPlan;
  $('#switch').textContent = selectedPlan
    ? t('Fotografia ↗', 'Photo ↗')
    : t('Pôdorys ↗', 'Floor plan ↗');
  $('#caption').textContent = selectedPlan
    ? t('02 / Dispozícia, 54 m²', '02 / Layout, 54 m²')
    : t('01 / Popoludnie pri okne', '01 / Afternoon light');
};
$('#about').onclick = () => {
  $('#details').open = true;
  $('#details').scrollIntoView({ block: 'nearest' });
};
function toUTC(day, h) {
  const estimate = date(day);
  estimate.setUTCHours(h);
  const localHour = +new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Bratislava',
    hour: 'numeric',
    hourCycle: 'h23',
  }).format(estimate);
  estimate.setUTCHours(h - (localHour - h));
  return estimate.toISOString().replaceAll('-', '').replaceAll(':', '').replace('.000', '');
}
$('#calendar').onclick = () => {
  if (!active) return;
  const { day, start, hours } = active;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Dvorna//Studio demo//EN',
    'BEGIN:VEVENT',
    'UID:dvorna-demo-' + day + '-' + start + '-' + hours,
    'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
    'DTSTART:' + toUTC(day, start),
    'DTEND:' + toUTC(day, start + hours),
    'TRANSP:TRANSPARENT',
    'SUMMARY:Dvorná / DEMO',
    'DESCRIPTION:' +
      t('Ukážková rezervácia fiktívneho ateliéru.', 'Practice reservation for a fictional studio.'),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];
  const a = document.createElement('a');
  a.download = 'Dvorna-DEMO.ics';
  a.href = URL.createObjectURL(
    new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
active = restore();
await sync();
document.body.dataset.ready = 'true';
if (parent !== window) {
  let last = 0;
  new ResizeObserver(() => {
    const h = Math.ceil($('#app').getBoundingClientRect().height);
    if (h !== last && h > 0) {
      last = h;
      parent.postMessage({ kind: 'lab-height', value: h }, location.origin);
    }
  }).observe($('#app'));
}
setInterval(countdown, 1000);
setInterval(() => {
  if (!document.hidden && !busy) sync();
}, 30000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && !busy) sync();
});
