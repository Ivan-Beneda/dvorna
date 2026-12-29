import {
  alternatives,
  asWeek,
  available,
  calendar,
  clock,
  closed,
  date,
  dayRuns,
  daySheet,
  durations,
  inside,
  minutes,
  plan,
  pause,
  prices,
  rateChange,
  remainingSeconds,
  remainingText,
  sameSlot,
  validCalendar,
  validSlot,
  setupMinutes,
  shift,
  span,
  starts,
  wrapMinutes,
  zone,
} from './booking.js';
const $ = (s) => document.querySelector(s);
const sk = new URLSearchParams(location.search).get('lang') === 'sk';
const t = (a, b) => (sk ? a : b);
const loc = t('sk-SK', 'en-GB');
document.documentElement.lang = t('sk', 'en');
const show = (d, options) => date(d).toLocaleDateString(loc, { ...options, timeZone: 'UTC' });
const money = (value) => t(value + ' €', '€' + value);
const hoursText = (h) => (sk ? h + (h === 8 ? ' hodín' : ' hodiny') : h + ' hours');
const days = ['Po', 'Ut', 'St', 'Št', 'Pi', 'So', 'Ne'];
const key = 'dv.own.1';
const long = (d) => show(d, { weekday: 'long', day: 'numeric', month: 'long' });
const endpoint = '/api/booking';
const room = t('Ateliér s denným svetlom', 'Daylight studio');
document.title = 'Dvorná — ' + room;
document.querySelector('meta[name=description]').content = t(
  'Ukážka rezervácie a rozpisu fotenia vo fiktívnom bratislavskom ateliéri.',
  'Plan and reserve a shoot at a fictional daylight studio in Bratislava.'
);
const minuteChoices = (list) =>
  list.map((n) => '<option value="' + n + '">' + n + ' min</option>').join('');
const phaseNames = [t('Príprava', 'Setup'), t('Fotenie', 'Shoot'), t('Upratanie', 'Pack down')];
const stops = {
  equipment: t('Kontrola techniky', 'Equipment check'),
  backdrop: t('Výmena pozadia', 'Backdrop change'),
  service: t('Servis ateliéru', 'Studio maintenance'),
};
const labels = {
  free: t('Voľné', 'Free'),
  mine: t('Váš termín', 'Your hold'),
  busy: t('Obsadené', 'Taken'),
  closed: t('Zatvorené', 'Closed'),
  pause: t('Výnimka', 'Closure'),
  preview: t('Výber', 'Preview'),
};
const symbol =
  '<svg class="symbol" viewBox="0 0 42 46" aria-hidden="true"><path d="M2 44V22C2 -3 40 -3 40 22V44Z M21 4V44 M2 23H40 M5.5 11.6L21 23 36.5 11.6" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>';
$('#app').innerHTML = `
<header>${symbol}<h1>Dvorná</h1><p>${room}<br>Bratislava, SK</p>
<button id="about" aria-controls="details">${t('O priestore', 'The space')} <span>↘</span></button>
<small>${t('UKÁŽKOVÝ WEB', 'DEMO SITE')}</small>
<a id="language" lang="${t('en', 'sk')}" href="?lang=${t('en', 'sk')}" aria-label="${t('EN · English', 'SK · Slovenčina')}">${t('EN', 'SK')}</a></header>
<div class="layout">
<figure>
<div id="space"><img src="./images/studio.webp" alt="${t('Modrá stolička a svetlo z oblúkových okien v ateliéri', 'Blue chair and light from the arched studio windows')}" width="1536" height="1024" fetchpriority="high">
<svg id="plan" viewBox="0 0 560 460" hidden aria-label="${t('Pôdorys ateliéru', 'Studio floor plan')}" role="img">
<desc>${t('Priestor má deväť krát šesť metrov. Naľavo sú tri okná, vpravo hore šatňa. Pozadie je vedľa vstupu.', 'The studio is nine metres by six. Three windows line the left wall. The changing room is at top right and the backdrop beside the entrance.')}</desc>
<g stroke="currentColor" fill="none" stroke-width="2">
  <path d="M75 92H489V368H75Z" stroke-width="1"/>
  <path stroke-width="6" d="M75 116V92H489V368H455M387 368H75V344M75 278V263M75 197V182"/>
  <path d="M387 368V300Q455 300 455 368 M332 94V161H361M413 161H486"/>
  <path d="M361 161V109Q413 109 413 161" stroke-width="1.5"/>
  <path stroke-dasharray="4 7" d="M75 53H489 M75 39V80 M489 39V80 M38 92V368 M24 92H60M24 368H60"/>
  <path stroke-width="3" d="M81 116V182 M81 197V263 M81 278V344"/>
  <path d="M125 297H344M125 338H344 M125 297V338M344 297V338"/>
  <path d="M122 346H347" stroke-width="5"/>
  <circle cx="244" cy="252" r="13"/>
  <path stroke-dasharray="5 6" d="M239 240L173 208M248 240L314 208"/>
  <g fill="currentColor">
    <path d="M157 220l19 -26 6 4 -19 26ZM329 220l-19 -26 -6 4 19 26Z"/>
    <circle cx="170" cy="208" r="4"/><circle cx="317" cy="208" r="4"/>
  </g>
</g>
<g fill="currentColor" text-anchor="middle" font-size="18">
  <text x="281" y="46">9 m</text>
  <text x="29" y="233" transform="rotate(-90 29 233)">6 m</text>
  <text x="448" y="134" font-size="15">${t('šatňa', 'changing')}</text>
  <text x="234" y="157">${t('ateliér', 'studio')}</text>
  <text x="234" y="323">${t('papierové pozadie', 'paper sweep')}</text>
  <text x="420" y="400">${t('vstup', 'entrance')} ↑</text>
  <text x="109" y="232" transform="rotate(-90 109 232)">${t('okná', 'windows')}</text>
</g></svg></div>
<figcaption>
  <span id="caption">${t('01 / Popoludnie pri okne', '01 / Afternoon light')}</span>
  <button id="switch" aria-controls="space">${t('Pôdorys', 'Floor plan')} ↗</button>
</figcaption>
</figure>
<section id="day-sheet" aria-labelledby="sheet-title" hidden>
  <div class="sheet-heading">
    <h3 id="sheet-title"></h3>
    <p id="free-hours"></p>
  </div>
  <ol id="strip"></ol>
  <div class="sheet-foot">
    <div id="legend" aria-hidden="true">
    ${Object.entries(labels).map(([state, name]) =>
        '<span data-state="' + state + '"><i></i>' + name + '</span>').join('')}
    </div>
    <button id="open-diary" aria-controls="exceptions">${t('Rozpis dňa', 'Day sheet')} ↘</button>
  </div>
</section>
<section class="book" aria-label="${t('Rezervácia a rozpis', 'Booking and schedule')}">
<section id="expired" hidden aria-labelledby="elapsed">
  <h2 tabindex="-1" id="elapsed" aria-describedby="last-slot restart-note"></h2>
  <p id="last-slot"></p>
  <p id="restart-note">${t('Žiadny termín už nedržíme. Pred novou rezerváciou si overte voľné časy.', 'No session is on hold. Check availability before making a new reservation.')}</p>
  <button class="submit" id="restart">${t('Pozrieť voľné časy', 'Check available times')} ↗</button>
</section>
<div id="choose">
  <div class="choose-heading">
    <h2 tabindex="-1">${t('Rezervácia', 'Book a session')}</h2>
    <button id="discard" hidden>${t('Naspäť bez zmien', 'Discard changes')}</button>
  </div>
  <section id="original" aria-labelledby="original-title" hidden>
    <div>
      <h3 id="original-title">${t('Pôvodný termín', 'Original session')}</h3>
      <p id="remaining" role="timer" aria-live="off"></p>
    </div>
    <p id="original-slot"></p>
  </section>
  <div class="duration" role="group" aria-label="${t('Trvanie a cena', 'Duration and rate')}">
    ${durations.map((h) => '<button data-h="' + h + '" disabled><span>' + hoursText(h) + '</span><b>' + money(prices[h]) + '</b></button>').join('')}
  </div>
  <div class="week">
    <h3 id="month"></h3>
    <button id="range" disabled aria-expanded="false" aria-controls="filters dates">
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
        <path d="M2 4H18V18H2Z M2 8H18 M6 1V6 M14 1V6 M6 11H8 M10 11H12 M6 14H8 M10 14H12" />
      </svg>
      <span>${t('6 týždňov', '6 weeks')}</span>
    </button>
    <button disabled id="prev" aria-label="${t('Predošlý týždeň', 'Previous week')}">←</button>
    <button disabled id="next" aria-label="${t('Ďalší týždeň', 'Next week')}">→</button>
  </div>
  <div id="filters" hidden>
    <label>${t('Začiatok', 'Start')} <select id="hour"></select></label>
    <label><input id="weekends" type="checkbox"> ${t('Len víkendy', 'Weekends only')}</label>
    <p id="count" role="status"></p>
  </div>
  <div id="dates" role="group" aria-labelledby="month" aria-describedby="guide"></div>
  <p class="sr" id="guide">${t('Šípkami do strán zmeníte deň, hore a dole týždeň. Home a End vyberú prvý a posledný voľný deň v týždni.', 'Use left or right to change day, up or down for weeks. Home and End select the first and last available day this week.')}</p>
  <p id="pause-note" hidden></p>
  <div class="selected"><h3 id="selected"></h3><span id="timezone"></span></div>
  <div id="times" role="group" aria-label="${t('Začiatok prenájmu', 'Session start')}"></div>
  <section id="recovery" hidden aria-labelledby="problem">
    <h3 tabindex="-1" id="problem"></h3>
    <p id="retained" hidden>
      <span id="still-held"></span>
      <b id="retain-left" role="timer" aria-live="off"></b>
    </p>
    <div id="options"></div>
  </section>
</div>
<div id="success" hidden>
  <div class="sticker">
    <svg viewBox="0 0 32 32" width="27" height="27" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
      <path d="M3 29V15a13 13 0 0 1 26 0v14Z M9 16l5 5L24 10"/>
    </svg>
    ${t('Skúšobná rezervácia', 'Demo reservation')}
  </div>
  <h2 tabindex="-1">${t('Termín je váš.', 'Time reserved.')}</h2>
  <p id="receipt"><span></span><span></span></p>
  <p id="expires" role="timer" aria-live="off"></p>
</div>
<section id="programme" hidden aria-labelledby="programme-title">
  <div class="selected">
    <h3 id="programme-title">${t('Rozpis fotenia', 'Shoot schedule')}</h3>
    <button id="adjust" aria-expanded="false" aria-controls="editor">${t('Upraviť časy', 'Edit timings')}</button>
  </div>
  <div id="editor" hidden>
    <label>${phaseNames[0]} <select id="setup">${minuteChoices(setupMinutes)}</select></label>
    <label>${phaseNames[2]} <select id="wrap">${minuteChoices(wrapMinutes)}</select></label>
    <p>${t('Obe časti patria do prenájmu. Čas na fotenie sa prepočíta automaticky.', 'Setup and pack down are included in the rental. Shooting time adjusts automatically.')}</p>
  </div>
  <svg id="ruler" viewBox="0 0 480 8" preserveAspectRatio="none" aria-hidden="true">
    <rect height="8"/><rect height="8"/><rect height="8"/>
  </svg>
  <ol id="phases">${phaseNames.map((name) => '<li><span>' + name + '</span> <b></b><small></small></li>').join('')}</ol>
  <p class="sr" id="price" aria-live="polite"></p>
</section>
<section id="review" aria-labelledby="review-title" hidden>
  <h3 id="review-title" class="sr">${t('Kontrola zmeny', 'Review the change')}</h3>
  <div class="comparison">
    <div id="from-slot">
      <span>${t('Teraz', 'Current')}<span class="date"></span></span>
      <b></b>
      <span class="rate"></span>
    </div>
    <svg viewBox="0 0 42 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
      <path d="M1 10H40 M31 1L40 10L31 19"/>
    </svg>
    <div id="to-slot">
      <span>${t('Po zmene', 'Proposed')}<span class="date"></span></span>
      <b></b>
      <span class="rate"></span>
    </div>
  </div>
  <div class="review-total">
    <p id="delta"></p>
    <p id="move-time" role="timer" aria-live="off"></p>
  </div>
  <p id="deadline">${t('Zmenou sa čas do uvoľnenia nepredĺži.', 'Changing the session does not extend the hold.')}</p>
</section>
<div class="decision">
  <button id="keep" hidden>${t('Ponechať pôvodný', 'Keep original')}</button>
  <button class="submit" id="submit" disabled>${t('Rezervovať na skúšku', 'Reserve demo slot')}</button>
</div>
<p class="sr" id="notice" role="status" aria-atomic="true"></p>
<div id="confirmed" hidden>
  <button id="reschedule" aria-controls="choose" hidden>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 3v18h14M4 8h16M8 1v5M16 1v5M4 4h16v6M9 15h13M17 10l5 5-5 5"/></svg>
    ${t('Zmeniť termín alebo dĺžku', 'Change date, time or length')}
  </button>
  <button class="submit" id="calendar">${t('Uložiť do kalendára', 'Save to calendar')} ↓</button>
  <div class="actions">
    <button id="print">${t('Vytlačiť rozpis', 'Print schedule')}</button>
    <button id="cancel">${t('Uvoľniť termín', 'Release booking')}</button>
  </div>
</div>
<div class="status">
  <p id="message" role="status">${t('Otváram kalendár…', 'Opening calendar…')}</p>
  <button id="refresh" aria-label="${t('Aktualizovať kalendár', 'Refresh calendar')}">↻</button>
</div>
</section>
</div>
<section id="paper" class="paper">
<h3>${t('Čo pripraviť', 'Before the shoot')}</h3>
<ul>
  <li>${t('Vlastný fotoaparát, objektívy a karty', 'Bring a camera, lenses and cards')}</li>
  <li>${t('Skontrolovať batérie a zálohu', 'Check batteries and backup storage')}</li>
  <li>${t('V ateliéri sú dva statívy a pozadie', 'Two light stands and a backdrop on site')}</li>
  <li>${t('Pripraviť oktabox a odrazovú dosku', 'Set up the octabox and reflector')}</li>
</ul>
<h3>${t('Zábery a poznámky', 'Shot list and notes')}</h3>
<div></div><div></div><div></div><div></div><div></div>
</section>
<details id="exceptions" hidden>
  <summary>${t('Denný rozpis a výnimky', 'Day sheet and opening hours')} <i>+</i></summary>
  <div class="hours-grid">
    <section aria-labelledby="inspector-title">
      <h3 id="inspector-title">${t('Obsadenosť ateliéru', 'Studio availability')}</h3>
      <div id="diary-nav">
        <button id="earlier" aria-label="${t('Predošlý deň', 'Previous day')}">←</button>
        <select id="inspect-day" aria-label="${t('Zobraziť deň', 'Inspect a day')}"></select>
        <button id="later" aria-label="${t('Ďalší deň', 'Next day')}">→</button>
      </div>
      <p id="diary-note" role="status"></p>
      <ol id="runs"></ol>
    </section>
    <section id="changes" aria-labelledby="changes-title">
      <h3 id="changes-title">${t('Otváracie hodiny', 'Opening hours')}</h3>
      <p>${t('V pondelok je vždy zatvorené. Ostatné dni platí čas 08:00 – 20:00 s nasledujúcimi výnimkami.', 'Closed on Mondays. Usual hours are 08:00–20:00 on all other days, with the following exceptions.')}</p>
      <ol id="exceptions-list"></ol>
    </section>
  </div>
</details>
<details id="details"><summary>${t('V cene prenájmu', 'Included with the space')} <i>+</i></summary>
<div class="amenities">
<article><b>54 m²</b><p>${t('Tri vysoké okná do dvora a samostatná šatňa. Od utorka do nedele medzi 8.00 a 20.00.', 'Three courtyard windows and a private changing room. Tuesday to Sunday from 08:00 to 20:00.')}</p></article>
<article><b>${t('Vybavenie', 'Equipment')}</b><p>${t('Dva statívy, oktabox, odrazová doska a papierové pozadie. Fotoaparát si prineste vlastný.', 'Two light stands, an octabox, a reflector and a paper backdrop. Bring your own camera.')}</p></article>
<article><b>${t('Prenájom', 'Rental')}</b><p>${durations.map((h) => h + ' h / ' + money(prices[h])).join(' &nbsp; · &nbsp; ')}</p><p>${t('Do času prenájmu rátajte aj prípravu a upratanie.', 'Allow time to set up and clear the space within your slot.')}</p></article>
</div>
<button id="back">${t('Späť k rezervácii', 'Back to booking')} ↑</button></details>
<footer>${t('Fiktívny ateliér. Skúšobná rezervácia zablokuje čas na 10 minút. Bez platby a osobných údajov.', 'Fictional studio. Demo bookings hold a slot for 10 minutes. No payment or personal details.')}</footer>`;
let active = null,
  pending = null,
  moving = false,
  opening = null,
  week = 0,
  day = '',
  hours = 2,
  start = 8,
  setup = 15,
  wrap = 15,
  busy = false,
  online = false,
  sampledAt = 0,
  ended = false,
  failedTarget = null,
  warnedAt = 601,
  serial = 0,
  selectedPlan = false;

const current = () => ({ day, start, hours, setup, wrap });
const receipt = () => !!active && !moving;
const slots = (d) => available(opening, d, hours, moving ? active : null);
const currentWeek = () =>
  Array.from({ length: 7 }, (_, i) => shift(opening.today, week * 7 + i + 1));
const maxWeek = () => Math.floor(opening.days / 7) - 1;
const selected = () => receipt() || slots(day).includes(start);
const buttonFor = (id, value) => document.querySelector('[data-' + id + '="' + value + '"]');
const formatted = (day) =>
  show(day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const todayLabel = (d) => show(d, { weekday: 'short', day: 'numeric', month: 'short' });
const bratislava = (d) => {
  const format = new Intl.DateTimeFormat('en-GB', { timeZone: zone, timeZoneName: 'shortOffset' });
  return (
    'Bratislava · ' +
    format
      .formatToParts(date(d))
      .find((p) => p.type === 'timeZoneName')
      .value.replace('GMT', 'UTC')
  );
};
const setText = (node, text) => {
  if (node.textContent !== text) node.textContent = text;
};

function note(label, kind = '') {
  setText($('#message'), label);
  $('#message').dataset.kind = kind;
}

function remember(record) {
  try {
    if (record) sessionStorage.setItem(key, JSON.stringify(record));
    else sessionStorage.removeItem(key);
  } catch {}
}

function restore() {
  try {
    const item = JSON.parse(sessionStorage.getItem(key));
    if (
      validSlot(item) &&
      /^[a-f0-9]{32}$/.test(item.code)
    ) {
      return {
        day: item.day,
        start: item.start,
        hours: item.hours,
        code: item.code,
        until: Number.isSafeInteger(item.until) && item.until > 0 ? item.until : undefined,
        setup: setupMinutes.includes(item.setup) ? item.setup : 15,
        wrap: wrapMinutes.includes(item.wrap) ? item.wrap : 15,
      };
    }
  } catch {}
  return null;
}

function confirmHold(item, preserve = false) {
  const unchanged = preserve && sameSlot(active, item) && active.until === item.until;
  if (unchanged) item = { ...item, setup: active.setup, wrap: active.wrap };
  const keepDraft = unchanged && moving;
  if (item) ended = false;
  if (!item || item.until !== active?.until) {
    warnedAt = 601;
    setText($('#notice'), '');
  }
  pending = null;
  active = item;
  remember(item);
  if (keepDraft) return;
  moving = false;
  if (item) {
    ({ day, start, hours, setup, wrap } = item);
    if (wide) setWide(false);
  }
}

function chooseDay(d, requested = start) {
  day = d;
  week = asWeek(opening, day);
  const free = slots(day);
  start = free.includes(requested) ? requested : free[0] || 8;
}

function chooseWeek(i) {
  const preferred = day ? shift(day, 7 * (i - week)) : '';
  week = i;
  const list = currentWeek();
  const match = list.includes(preferred) && slots(preferred).length;
  chooseDay(match ? preferred : list.find((d) => slots(d).length) || list.find((d) => !closed(d)));
}

function monthRange(list) {
  const first = list[0],
    last = list.at(-1);
  const a = show(first, { month: 'long' }),
    b = show(last, { month: 'long' });
  const startYear = first.slice(0, 4),
    endYear = last.slice(0, 4);
  if (startYear !== endYear) return a + ' ' + startYear + ' – ' + b + ' ' + endYear;
  return (a === b ? a : a + ' – ' + b) + ' ' + endYear;
}

let wide = false;
const allDays = () => Array.from({ length: opening.days }, (_, i) => shift(opening.today, i + 1));
const weekend = (d) => [0, 6].includes(date(d).getUTCDay());
const visibleDays = () => ($('#weekends').checked ? allDays().filter(weekend) : allDays());
const match = (d) => {
  const hour = +$('#hour').value;
  if ($('#weekends').checked && !weekend(d)) return false;
  return hour ? slots(d).includes(hour) : !!slots(d).length;
};

function setWide(value) {
  wide = value;
  $('#filters').hidden = !wide;
  $('#prev').hidden = $('#next').hidden = wide;
  $('#range').setAttribute('aria-expanded', String(wide));
  $('#range span').textContent = wide
    ? t('Späť na týždeň', 'Back to week')
    : t('6 týždňov', '6 weeks');
  $('#dates').classList.toggle('open', wide);
  $('#times').hidden = $('#choose .selected').hidden = wide;
  if (wide) {
    $('#hour').replaceChildren(new Option(t('Kedykoľvek', 'Any time'), '0'));
    for (const s of starts(hours)) $('#hour').add(new Option(clock(s), String(s)));
    $('#weekends').checked = false;
  }
}

function overviewKey(event) {
  const days = visibleDays();
  const index = days.indexOf(event.target.dataset.day);
  const columns = $('#weekends').checked ? 4 : 7;
  const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -columns, ArrowDown: columns };
  let target;
  if (event.key === 'Home') target = days.find(match);
  else if (event.key === 'End') target = days.findLast(match);
  else if (Object.hasOwn(moves, event.key)) {
    const move = moves[event.key];
    for (let i = index + move; i >= 0 && i < days.length; i += move) {
      if (match(days[i])) {
        target = days[i];
        break;
      }
    }
  } else return;
  event.preventDefault();
  if (target) {
    event.target.tabIndex = -1;
    const dest = buttonFor('day', target);
    dest.tabIndex = 0;
    dest.focus();
  }
}

function dayKey(event) {
  if (wide) return overviewKey(event);
  const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  let target;
  if (event.key === 'Home') target = currentWeek().find((d) => slots(d).length);
  else if (event.key === 'End') target = currentWeek().findLast((d) => slots(d).length);
  else if (Object.hasOwn(moves, event.key)) {
    const move = moves[event.key];
    let d = shift(event.target.dataset.day, move);
    while (inside(opening, d)) {
      if (slots(d).length) {
        target = d;
        break;
      }
      d = shift(d, move);
    }
  } else return;
  event.preventDefault();
  if (target) {
    chooseDay(target);
    draw();
    buttonFor('day', day).focus();
  }
}

function dayButton(d) {
  const btn = document.createElement('button');
  const dt = date(d);
  const name = sk ? days[(dt.getUTCDay() + 6) % 7] : show(d, { weekday: 'short' });
  const free = slots(d);
  const stop = pause(opening, d);
  const description = (closed(d)
    ? labels.closed
    : t('voľné začiatky', 'available starts') + ' ' + free.length) +
    (stop ? ' · ' + stopText(stop) : '');
  if (stop) btn.dataset.pause = stop[3];
  btn.dataset.day = d;
  btn.disabled = busy || (wide ? !match(d) : !free.length);
  if (wide) btn.tabIndex = -1;
  btn.setAttribute('aria-pressed', String(day === d && !!free.length));
  btn.setAttribute('aria-description', formatted(d) + ', ' + description);
  btn.title = formatted(d) + ' · ' + description;
  const tag = document.createElement('span');
  tag.textContent = name;
  const strip = document.createElement('i');
  strip.setAttribute('aria-hidden', 'true');
  for (const s of starts(hours)) {
    const segment = document.createElement('i');
    if (free.includes(s)) segment.className = 'free';
    strip.append(segment);
  }
  const number = wide ? dt.getUTCDate() + '/' + (dt.getUTCMonth() + 1) : String(dt.getUTCDate());
  btn.append(tag, ' ' + number, strip);
  btn.onkeydown = dayKey;
  btn.onclick = () => {
    chooseDay(d, wide ? +$('#hour').value || start : start);
    setWide(false);
    draw();
    buttonFor('day', day).focus({ preventScroll: true });
  };
  return btn;
}

function timeButton(s) {
  const btn = document.createElement('button');
  btn.textContent = clock(s);
  btn.dataset.start = s;
  btn.setAttribute('aria-pressed', String(start === s && slots(day).includes(s)));
  btn.disabled = !slots(day).includes(s) || busy;
  const stop = pause(opening, day, s, hours);
  const blocked = stop ? stops[stop[3]] : (!slots(day).includes(s) ? labels.busy : '');
  if (stop) btn.dataset.pause = stop[3];
  btn.title = span(s, hours) + (blocked ? ', ' + blocked : '');
  btn.setAttribute('aria-label', btn.title);
  btn.onclick = () => {
    start = s;
    draw();
    buttonFor('start', start).focus({ preventScroll: true });
  };
  return btn;
}

function showProblem() {
  const allFull = currentWeek().every((d) => !slots(d).length);
  const options = alternatives(opening, day, start, hours, moving ? active : null);
  setText($('#problem'), !inside(opening, day)
    ? t('Tento dátum je už mimo kalendára.', 'This date is outside the booking window.')
    : allFull
      ? t('Na tento týždeň nie je voľný termín.', 'No sessions available this week.')
      : span(start, hours) + t(' už nie je voľný termín.', ' is unavailable.'));
  $('#retained').hidden = !moving || !online;
  if (moving && online) {
    setText($('#still-held'), t('Platí ', 'Held ') + todayLabel(active.day) + ' · ' +
      span(active.start, active.hours));
    $('#problem').setAttribute('aria-describedby', 'still-held');
  } else $('#problem').removeAttribute('aria-describedby');
  $('#options').replaceChildren();
  if (!options.length) {
    $('#options').textContent = t(
      'Skúste kratší prenájom alebo obnovte kalendár.',
      'Try a shorter session or refresh the calendar.'
    );
  }
  for (const option of options) {
    const btn = document.createElement('button');
    btn.dataset.option = option.day + '-' + option.start;
    btn.textContent = todayLabel(option.day) + ' · ' + span(option.start, hours) + ' ↗';
    btn.disabled = busy;
    btn.onclick = () => {
      chooseDay(option.day, option.start);
      draw();
      buttonFor('start', start).focus();
    };
    $('#options').append(btn);
  }
}

function showCalendar() {
  const list = wide ? visibleDays() : currentWeek();
  $('#dates').classList.toggle('weekends', wide && $('#weekends').checked);
  const focus = document.activeElement?.dataset;
  $('#range').disabled = busy;
  setText($('#month'), monthRange(list));
  if (wide) {
    const selectedHour = $('#hour').value;
    if ($('#hour').options.length !== starts(hours).length + 1) {
      $('#hour').options.length = 1;
      for (const s of starts(hours)) $('#hour').add(new Option(clock(s), String(s)));
      if (starts(hours).includes(+selectedHour)) $('#hour').value = selectedHour;
    }
    const count = list.filter(match).length;
    setText(
      $('#count'),
      count
        ? t('Voľné dni', 'Available days') +
            ' ' +
            count +
            ' / ' +
            list.length +
            t(' · Plné dieliky označujú voľné začiatky.', ' · Filled marks show free starts.')
        : t(
            'Žiaden termín nevyhovuje. Skúste iný čas alebo dĺžku.',
            'No match. Try another start or duration.'
          )
    );
  }
  $('#prev').disabled = week === 0 || busy;
  $('#next').disabled = week >= maxWeek() || busy;
  for (const el of document.querySelectorAll('[data-h]')) {
    el.setAttribute('aria-pressed', String(+el.dataset.h === hours));
    el.disabled = busy;
  }
  $('#dates').replaceChildren(...list.map(dayButton));
  if (wide) {
    const tab = [focus?.day, day, list.find(match)].find((d) => d && match(d));
    if (tab) buttonFor('day', tab).tabIndex = 0;
  }
  const changes = (opening.exceptions || []).filter(([d]) => !wide && list.includes(d));
  $('#pause-note').hidden = !changes.length;
  setText($('#pause-note'), changes.map((e) => todayLabel(e[0]) + ' · ' + stopText(e)).join('  /  '));
  setText($('#selected'), long(day));
  setText($('#timezone'), bratislava(day));
  $('#times').replaceChildren(...starts(hours).map(timeButton));
  $('#recovery').hidden = wide || selected();
  if (!wide && !selected()) showProblem();
  if (!busy && focus?.option) {
    const target = selected() ? buttonFor('start', start) : buttonFor('option', focus.option);
    (target || $('#problem')).focus({ preventScroll: true });
  }
  if (focus?.day || focus?.start) {
    const target = focus.day ? buttonFor('day', focus.day) : buttonFor('start', focus.start);
    if (target && !target.disabled) target.focus({ preventScroll: true });
    else if (!busy && !wide && !selected()) $('#problem').focus({ preventScroll: true });
  }
}

function showPlan() {
  const parts = plan(current());
  $('#setup').value = String(setup);
  $('#wrap').value = String(wrap);
  $('#setup').disabled = $('#wrap').disabled = busy;
  const lines = [...document.querySelectorAll('#phases li')];
  let x = 0;
  parts.forEach(({ from, to, duration }, i) => {
    const rect = $('#ruler').children[i];
    const width = (duration * 480) / (hours * 60);
    rect.setAttribute('x', String(x));
    rect.setAttribute('width', String(width));
    x += width;
    setText(lines[i].querySelector('small'), minutes(from) + '–' + minutes(to));
    setText(lines[i].querySelector('b'), duration + ' min');
  });
  setText(
    $('#price'),
    formatted(day) +
      ', ' +
      span(start, hours) +
      ', ' +
      money(prices[hours]) +
      '. ' +
      phaseNames[1] +
      ' ' +
      parts[1].duration +
      ' min.' +
      (moving && !sameSlot(current(), active) ? ' ' + difference() + '.' : '')
  );
}

function stopText([, from, length, kind]) {
  return stops[kind] + ' · ' + (length === 12 ? labels.closed : span(from, length));
}

function showDay() {
  const view = daySheet(opening, day, active, selected() && !receipt() && !ended ? current() : null);
  $('#day-sheet').hidden = !view.length;
  if (!view.length) return;
  setText($('#sheet-title'), todayLabel(day));
  const free = view.filter((x) => x.state === 'free').length * 2;
  setText($('#free-hours'), labels.free + ' · ' + free + ' h');
  const present = new Set();
  const segments = view.map(({ start, selected, state, reason }) => {
    present.add(state);
    if (selected) present.add('preview');
    const li = document.createElement('li');
    li.dataset.state = state;
    if (selected) li.dataset.preview = '';
    li.title = span(start, 2) + ' · ' + (reason ? stops[reason] : labels[state]) +
      (selected ? ' · ' + labels.preview : '');
    const mark = document.createElement('span');
    mark.setAttribute('aria-hidden', 'true');
    mark.textContent = String(start).padStart(2, '0');
    const accessible = document.createElement('span');
    accessible.className = 'sr';
    accessible.textContent = li.title;
    li.append(mark, document.createElement('i'), accessible);
    return li;
  });
  $('#strip').replaceChildren(...segments);
  for (const label of $('#legend').children) label.hidden = !present.has(label.dataset.state);
}

function diaryDate(date) {
  $('#inspect-day').value = date;
  renderDiary();
}

function renderDiary() {
  const inspected = $('#inspect-day').value;
  if (!inspected) return;
  const index = $('#inspect-day').selectedIndex;
  $('#earlier').disabled = index === 0;
  $('#later').disabled = index === opening.days - 1;
  const runs = dayRuns(opening, inspected, active);
  const free = runs.filter((r) => r.state === 'free').reduce((n, r) => n + r.hours, 0);
  setText($('#diary-note'), todayLabel(inspected) + ' · ' + labels.free + ' ' + free + ' h · ' +
    bratislava(inspected));
  const focus = document.activeElement?.dataset.pick;
  const availableStarts = slots(inspected);
  const rows = runs.map(({ start, hours: length, state, reason }) => {
    const row = document.createElement('li');
    row.dataset.state = state;
    for (const text of [span(start, length), reason ? stops[reason] : labels[state]]) {
      const field = document.createElement('span');
      field.textContent = text;
      row.append(field);
    }
    const pick = availableStarts.find((at) => at >= start && at < start + length &&
      (!moving || !sameSlot(active, { day: inspected, start: at, hours })));
    if (!receipt() && !ended && pick !== undefined) {
      const button = document.createElement('button');
      button.dataset.pick = String(pick);
      button.textContent = t('Vybrať ', 'Select ') + clock(pick) + ' · ' + hours + ' h ↑';
      button.disabled = busy;
      button.onclick = () => {
        if (wide) setWide(false);
        chooseDay(inspected, pick);
        draw();
        buttonFor('start', pick).focus();
      };
      row.append(button);
    }
    return row;
  });
  $('#runs').replaceChildren(...rows);
  if (focus && !busy)
    (buttonFor('pick', focus) || $('#inspect-day')).focus({ preventScroll: true });
}

function showExceptions() {
  const exceptions = opening.exceptions || [];
  $('#exceptions').hidden = false;
  $('#changes').hidden = !opening.exceptions;
  const select = $('#inspect-day');
  if (select.dataset.today !== opening.today) {
    const prior = select.value;
    select.replaceChildren(...allDays().map((d) => new Option(formatted(d), d)));
    select.dataset.today = opening.today;
    if (inside(opening, prior)) select.value = prior;
    else if (inside(opening, day)) select.value = day;
  }
  renderDiary();
  const jump = document.activeElement?.dataset.jump;
  const rows = exceptions.map(([date, from, length, reason]) => {
    const row = document.createElement('li');
    const btn = document.createElement('button');
    btn.textContent = todayLabel(date) + ' ↖';
    btn.dataset.jump = date;
    btn.setAttribute('aria-label', btn.textContent + ' · ' + t('Rozpis dňa', 'Day sheet'));
    btn.onclick = () => {
      diaryDate(date);
      $('#inspect-day').focus();
    };
    row.append(btn);
    for (const text of [stops[reason], length === 12 ? labels.closed : span(from, length)]) {
      const field = document.createElement('span');
      field.textContent = text;
      row.append(field);
    }
    return row;
  });
  $('#exceptions-list').replaceChildren(...rows);
  if (jump) (buttonFor('jump', jump) || $('#exceptions summary')).focus({ preventScroll: true });
}

$('#open-diary').onclick = () => {
  $('#exceptions').open = true;
  diaryDate(inside(opening, day) ? day : shift(opening.today, 1));
  $('#inspect-day').focus();
  $('#exceptions').scrollIntoView({ block: 'nearest' });
};
$('#inspect-day').onchange = renderDiary;
for (const step of [-1, 1]) {
  const arrow = $(step < 0 ? '#earlier' : '#later');
  arrow.onclick = () => {
    const next = shift($('#inspect-day').value, step);
    if (!inside(opening, next)) return;
    diaryDate(next);
    if (arrow.disabled) $('#inspect-day').focus();
  };
}

const leftOn = (item) => remainingSeconds(item.until, opening.now, performance.now() - sampledAt);
function slotLabel(item) {
  return todayLabel(item.day) + ' · ' + span(item.start, item.hours) + ' · ' + money(prices[item.hours]);
}

function difference() {
  const change = rateChange(active, current());
  return change === 0 ? t('Rovnaká cena', 'Same price') :
    t('Rozdiel ', 'Change ') + (change > 0 ? '+' : '−') + money(Math.abs(change));
}

function showReview(visible) {
  $('#review').hidden = !visible;
  $('#keep').hidden = !moving || wide || sameSlot(current(), active);
  $('#keep').disabled = busy || !online;
  $('#remaining').setAttribute('aria-hidden', String(visible || !$('#retained').hidden &&
    !$('#recovery').hidden));
  if (!visible) {
    $('#submit').removeAttribute('aria-describedby');
    return;
  }
  for (const [selector, item] of [['#from-slot', active], ['#to-slot', current()]]) {
    const field = $(selector);
    setText(field.querySelector('.date'), ' · ' + todayLabel(item.day));
    setText(field.querySelector('b'), span(item.start, item.hours));
    setText(field.querySelector('.rate'), item.hours + ' h · ' + money(prices[item.hours]));
  }
  setText($('#delta'), difference());
  // A focused button gets a stable description. The ticking timer stays
  // separately readable and only the one-minute / final warnings go live.
  $('#submit').setAttribute('aria-describedby',
    'from-slot to-slot delta deadline' + (failedTarget ? ' message' : ''));
}

function draw() {
  if (!opening) return;
  const held = receipt();
  const changed = moving && !sameSlot(current(), active);
  const applies = selected() && (!moving || changed);
  if (!moving || !sameSlot(current(), failedTarget)) failedTarget = null;
  $('#expired').hidden = !ended;
  $('#restart').disabled = !online || busy || !!pending;
  $('#choose').hidden = held || ended;
  $('#success').hidden = $('#confirmed').hidden = !held;
  $('#refresh').disabled = busy;
  $('#discard').hidden = $('#original').hidden = !moving;
  $('#discard').disabled = busy;
  $('#reschedule').hidden = !opening.exceptions;
  $('#reschedule').disabled = busy || !online;
  $('#adjust').hidden = moving;
  setText($('#choose h2'), moving
    ? t('Zmena termínu', 'Change session')
    : t('Rezervácia', 'Book a session'));
  if (held) {
    setText($('#receipt span'), formatted(day));
    setText($('#receipt span:last-child'), span(start, hours) + ' · ' + money(prices[hours]));
    $('#cancel').disabled = $('#calendar').disabled = $('#print').disabled = busy;
  } else if (!ended) showCalendar();
  showDay();
  showExceptions();
  $('#programme').hidden = ended || wide || !selected();
  if (selected() && !ended) showPlan();
  if (moving) setText($('#original-slot'), slotLabel(active));
  showReview(changed && !wide && selected());
  if (moving && online && !busy) note(statusText(), failedTarget && selected() ? 'error' : '');
  $('#submit').hidden = wide || held || ended || !selected() || (moving && !changed);
  $('#submit').disabled = wide || held || ended || !online || busy || !applies;
  const submit = moving
    ? t('Uložiť zmenu', 'Save change')
    : t('Rezervovať na skúšku', 'Reserve demo slot');
  setText($('#submit'), busy
    ? t('Čakajte…', 'Please wait…')
    : submit + ' · ' + money(prices[hours]) + '  ↗');
  if (active) countdown();
}

// Never turn the old confirmation into a new reservation under a finger
// or a keyboard shortcut. A fresh booking requires a separate restart.
function endHold(owner, checking = false) {
  const expired = !leftOn(owner);
  if (checking) {
    pending = owner; // keep the last proof while checking the server
    active = null;
    moving = false;
  } else confirmHold(null);
  ended = true;
  if (wide) setWide(false);
  edit(false);
  setText($('#elapsed'), checking
    ? t('Overenie termínu', 'Checking the hold')
    : expired ? t('Čas rezervácie uplynul.', 'Your hold expired.') : gone);
  setText($('#last-slot'), slotLabel(owner));
  $('#restart-note').hidden = checking;
}

function countdown() {
  if (!active?.until) return;
  const seconds = leftOn(active);
  const left = remainingText(seconds);
  setText($('#expires'), t('Čas do uvoľnenia', 'Time remaining') + '  ' + left);
  setText($('#remaining'), t('Zostáva ', 'Time left ') + left);
  setText($('#retain-left'), t('Zostáva ' + left, left + ' left'));
  setText($('#move-time'), t('Zostáva ' + left, left + ' left on this hold'));
  $('#move-time').classList.toggle('soon', seconds <= 60);
  if (!seconds && !busy) {
    const focus = document.activeElement?.closest('.book');
    endHold(active, true);
    online = false;
    note(t('Overujem stav rezervácie…', 'Checking your reservation…'));
    draw();
    if (focus) $('#elapsed').focus();
    sync();
    return;
  }
  if (seconds > 0) {
    if (seconds <= 20 && warnedAt > 20)
      setText($('#notice'), t('Zostáva najviac 20 sekúnd.', '20 seconds or less left on this hold.'));
    else if (seconds <= 60 && warnedAt > 60)
      setText($('#notice'), t('Zostáva najviac minúta.', 'One minute or less left on this hold.'));
    warnedAt = Math.min(warnedAt, seconds);
  }
}

const messageError = t(
  'Kalendár je nedostupný. Skúste aktualizovať.',
  'Calendar offline. Try refreshing.'
);
const unknownResult = t(
  'Výsledok nepoznáme. Obnovte kalendár na kontrolu.',
  'Hold unconfirmed. Refresh the calendar to check.'
);
const keepOriginal = t(
  'Bez potvrdenia sa termín nezmení.',
  'Your session changes only after confirmation.'
);
const moved = t(
  'Termín je zmenený. Ak ste uložili starý záznam do kalendára, nahraďte ho.',
  'Session changed. Replace the old calendar entry if you saved one.'
);
const gone = t('Rezervácia už nie je aktívna.', 'This hold is no longer active.');

async function post(action, item, target) {
  const headers = { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Studio-Action': '1' };
  const form = action === 'locate'
    ? { action, code: item.code, until: item.until }
    : { action, day: item.day, start: item.start, hours: item.hours, code: item.code };
  if (action === 'move') {
    form.to = target.day;
    form.at = target.start;
    form.duration = target.hours;
    form.until = item.until;
  }
  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: new URLSearchParams(form).toString(),
    signal: AbortSignal.timeout(8000),
  });
  const { status } = res;
  if (status === 409 || status === 404 || status === 400) return { status };
  if (!res.ok) throw Error('offline');
  const data = await res.json();
  const { until } = data;
  if (!Number.isSafeInteger(until) || (action === 'cancel' ? until !== 0 : until <= 0))
    throw Error('invalid response');
  if (action === 'move' || action === 'locate') {
    if (until !== item.until || !validSlot(data) || (target && !sameSlot(data, target)))
      throw Error('invalid location');
    return { status, until, slot: { day: data.day, start: data.start, hours: data.hours } };
  }
  return { status, until };
}

// Keep the last confirmed coordinates until a change is acknowledged. A
// reload during a move can find the new slot using proof and original expiry.
async function resolveHold(owner, view = opening) {
  const current = await post('check', owner);
  if (current.until) return { ...owner, until: current.until };
  if (owner.until && view?.exceptions) {
    const found = await post('locate', owner);
    if (found.until) return { ...owner, ...found.slot, until: found.until };
  }
  return null;
}

function statusText() {
  if (ended) return $('#elapsed').textContent;
  if (moving && !wide && !selected())
    return t('Nový termín je nedostupný. Pôvodný termín stále platí.',
      'That time is unavailable. Your original hold is still valid.');
  if (moving && sameSlot(current(), failedTarget))
    return t('Zmena sa neuložila. Stále platí pôvodný termín. Skúste to znova.',
      'Change not saved. Your original session is still held. Please try again.');
  if (moving && sameSlot(current(), active))
    return t('Vyberte iný deň, čas alebo dĺžku.', 'Choose a different date, time or length.');
  if (moving) return keepOriginal;
  return active
    ? t('Rezerváciu môžete uvoľniť aj skôr.', 'You can release your slot early.')
    : t('Skúšobná rezervácia na 10 minút. Bez platby.', '10-minute demo hold. No payment.');
}

async function sync(message = '') {
  if (busy) return;
  const version = ++serial;
  const wasEnded = ended;
  const wasMoving = moving;
  try {
    const res = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw Error();
    const data = await res.json();
    if (version !== serial) return;
    if (!validCalendar(data)) throw Error('invalid calendar');
    const sample = performance.now();
    const owner = active || pending;
    const confirmed = owner ? await resolveHold(owner, data) : null;
    if (version !== serial) return;
    opening = data;
    sampledAt = sample;
    if (owner) {
      if (confirmed) {
        if (!sameSlot(owner, confirmed)) message = moved;
        confirmHold(confirmed, !!opening.exceptions);
      } else {
        if (owner.until) endHold(owner);
        else confirmHold(null);
        message = ended ? statusText() : gone;
        if (!inside(opening, day)) day = '';
      }
    }
    online = true;
    if (!day) chooseWeek(0);
    else week = Math.max(0, Math.min(maxWeek(), asWeek(opening, day)));
    note(message || statusText());
  } catch {
    if (version !== serial) return;
    online = false;
    if (opening && !day) chooseWeek(0);
    note(pending ? unknownResult : messageError, 'error');
  }
  const prior = document.activeElement;
  const withinBooking = prior.closest('.book');
  draw();
  if (ended && pending && !online && withinBooking) $('#refresh').focus();
  else if (ended && !wasEnded && withinBooking) $('#elapsed').focus();
  else if (receipt() && (wasMoving || wasEnded) && withinBooking) $('#success h2').focus();
  else if (moving && !wide && !selected() && prior.id === 'submit') $('#problem').focus();
}

async function change(action) {
  if (busy || !opening || ended) return;
  if (active && !leftOn(active)) return countdown();
  if (action === 'book' && (!online || !selected() || active)) return;
  if (action === 'cancel' && !receipt()) return;
  if (action === 'move' && (!moving || !online || !selected() || sameSlot(active, current()))) return;
  serial++;
  failedTarget = null;
  busy = true;
  draw();
  const target = action === 'move' ? current() : undefined;
  const item = active || {
    ...current(),
    code: Array.from(crypto.getRandomValues(new Uint8Array(16)))
      .map((x) => x.toString(16).padStart(2, '0'))
      .join(''),
  };
  if (action === 'book') {
    pending = item;
    remember(item);
  }
  let message = '';
  try {
    const res = await post(action, item, target);
    if (res.until) {
      confirmHold({ ...item, ...res.slot, until: res.until });
      if (target) message = moved;
    } else if (target) {
      // The next read checks both coordinates and the original proof. If
      // availability returns in between, still tell the user nothing moved.
      failedTarget = target;
    } else {
      confirmHold(null);
      message =
        res.status === 409
          ? t('Termín medzitým obsadili. Vyberte iný čas.', 'Someone just booked that slot. Pick another time.')
          : res.status === 400
            ? t('Termín je mimo kalendára.', 'This date is outside the calendar.')
            : t('Rezervácia je uvoľnená.', 'Booking released.');
      if (action === 'cancel' && res.status === 404) {
        const updated = await resolveHold(item);
        if (updated) {
          confirmHold(updated);
          message = moved;
        }
      }
    }
  } catch {
    try {
      const recovered = await resolveHold(item);
      if (!recovered && target) endHold(item);
      else confirmHold(recovered, !!target);
      if (target) {
        if (sameSlot(recovered, item)) failedTarget = target;
        else message = recovered ? moved : statusText();
      } else if (!recovered && action === 'book') {
        message = t('Termín sa nepodarilo rezervovať.', 'The slot could not be held.');
      }
    } catch {
      pending = item;
      remember(item);
      active = null;
      moving = false;
      online = false;
      busy = false;
      note(unknownResult, 'error');
      draw();
      $('#refresh').focus();
      return;
    }
  } finally {
    busy = false;
  }
  online = false;
  if (!active && !inside(opening, day)) day = '';
  await sync(message);
  if (receipt()) $('#success h2').focus();
  else if (!online) $('#refresh').focus();
  else if (ended) $('#elapsed').focus();
  else if (!selected()) $('#problem').focus();
  else if (failedTarget) $('#submit').focus();
  else buttonFor('start', start)?.focus();
}

function discard() {
  if (!moving || busy) return;
  if (!leftOn(active)) return countdown();
  confirmHold(active);
  note(online ? statusText() : messageError, online ? '' : 'error');
  draw();
  (online ? $('#reschedule') : $('#refresh')).focus();
}
$('#restart').onclick = () => {
  if (!ended || pending || busy || !online) return;
  ended = false;
  if (!inside(opening, day)) chooseWeek(0);
  note(statusText());
  draw();
  (selected() ? $('#choose h2') : $('#problem')).focus();
};
$('#keep').onclick = $('#discard').onclick = discard;
$('#reschedule').onclick = () => {
  if (!receipt() || busy || !online) return;
  if (!leftOn(active)) return countdown();
  if (!inside(opening, day)) chooseWeek(0);
  moving = true;
  edit(false);
  note(statusText());
  draw();
  $('#choose h2').focus();
};
document.addEventListener('keydown', (event) => {
  if (!event.defaultPrevented && event.key === 'Escape' && moving && !wide) {
    event.preventDefault();
    discard();
  }
});

$('#range').onclick = () => {
  setWide(!wide);
  draw();
  if (wide) $('#hour').focus();
};
$('#filters').onchange = draw;
$('#choose').addEventListener('keydown', (event) => {
  if (wide && event.key === 'Escape') {
    event.preventDefault();
    setWide(false);
    draw();
    $('#range').focus();
  }
});

$('#submit').onclick = () => change(moving ? 'move' : 'book');
$('#cancel').onclick = () => change('cancel');
$('#refresh').onclick = () => sync();
for (const el of document.querySelectorAll('[data-h]')) {
  el.onclick = () => {
    hours = Number(el.dataset.h);
    if (slots(day).length) chooseDay(day);
    else if (!starts(hours).includes(start)) start = 8;
    draw();
  };
}
for (const move of [-1, 1]) {
  const button = $(move < 0 ? '#prev' : '#next');
  button.onclick = () => {
    chooseWeek(week + move);
    draw();
    if (button.disabled) {
      if (selected()) buttonFor('day', day).focus();
      else $('#problem').focus();
    }
  };
}

function edit(open) {
  $('#editor').hidden = !open;
  $('#adjust').setAttribute('aria-expanded', String(open));
  $('#adjust').textContent = open ? t('Hotovo', 'Done') : t('Upraviť časy', 'Edit timings');
}
$('#adjust').onclick = () => edit($('#editor').hidden);
$('#editor').onkeydown = (event) => {
  if (event.key === 'Escape') {
    edit(false);
    $('#adjust').focus();
  }
};
$('#editor').onchange = () => {
  setup = +$('#setup').value;
  wrap = +$('#wrap').value;
  if (active) confirmHold({ ...active, setup, wrap });
  showPlan();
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
  $('#details summary').focus();
  $('#details').scrollIntoView({ block: 'nearest' });
};
$('#back').onclick = () => {
  $('#details').open = false;
  $(receipt() ? '#success h2' : '#choose h2').focus();
};
$('#print').onclick = () => window.print();
$('#calendar').onclick = () => {
  if (!receipt()) return;
  const a = document.createElement('a');
  a.download = 'Dvorna-DEMO.ics';
  a.href = URL.createObjectURL(
    new Blob([calendar(active, sk)], { type: 'text/calendar;charset=utf-8' })
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};

pending = restore();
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
