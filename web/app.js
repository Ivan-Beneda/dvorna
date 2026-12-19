import {
  alternatives,
  asWeek,
  available,
  calendar,
  clock,
  closed,
  date,
  durations,
  inside,
  minutes,
  plan,
  prices,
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
const symbol =
  '<svg class="symbol" viewBox="0 0 42 46" aria-hidden="true"><path d="M2 44V22C2 -3 40 -3 40 22V44Z M21 4V44 M2 23H40 M5.5 11.6L21 23 36.5 11.6" fill="none" stroke="currentColor" stroke-width="2.5"/></svg>';
$('#app').innerHTML = `
<header>${symbol}<h1>Dvorná</h1><p>${room}<br>Bratislava, SK</p>
<button id="about" aria-controls="details">${t('O priestore', 'The space')} <span>↘</span></button>
<small>${t('UKÁŽKOVÝ WEB', 'DEMO SITE')}</small></header>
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
<section class="book" aria-label="${t('Rezervácia a rozpis', 'Booking and schedule')}">
<div id="choose">
  <h2 tabindex="-1">${t('Rezervácia', 'Book a session')}</h2>
  <div class="duration" role="group" aria-label="${t('Trvanie a cena', 'Duration and rate')}">
    ${durations.map((h) => '<button data-h="' + h + '" disabled><span>' + hoursText(h) + '</span><b>' + prices[h] + ' €</b></button>').join('')}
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
  <div class="selected"><h3 id="selected"></h3><span id="timezone"></span></div>
  <div id="times" role="group" aria-label="${t('Začiatok prenájmu', 'Session start')}"></div>
  <section id="recovery" hidden aria-labelledby="problem">
    <h3 tabindex="-1" id="problem"></h3>
    <div id="options"></div>
  </section>
</div>
<div id="success" hidden>
  <div class="sticker">${symbol} Dvorná</div>
  <h2 tabindex="-1">${t('Termín je váš.', 'Time reserved.')}</h2>
  <p id="receipt"><span></span><span></span></p>
  <p id="expires" role="timer"></p>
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
<button class="submit" id="submit" disabled>${t('Rezervovať na skúšku', 'Reserve demo slot')}</button>
<div id="confirmed" hidden>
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
<details id="details"><summary>${t('V cene prenájmu', 'Included with the space')} <i>+</i></summary>
<div class="amenities">
<article><b>54 m²</b><p>${t('Tri vysoké okná do dvora a samostatná šatňa. Od utorka do nedele medzi 8.00 a 20.00.', 'Three courtyard windows and a private changing room. Tuesday to Sunday from 08:00 to 20:00.')}</p></article>
<article><b>${t('Vybavenie', 'Equipment')}</b><p>${t('Dva statívy, oktabox, odrazová doska a papierové pozadie. Fotoaparát si prineste vlastný.', 'Two light stands, an octabox, a reflector and a paper backdrop. Bring your own camera.')}</p></article>
<article><b>${t('Prenájom', 'Rental')}</b><p>2 h / 64 € &nbsp; · &nbsp; 4 h / 108 € &nbsp; · &nbsp; 8 h / 184 €</p><p>${t('Do času prenájmu rátajte aj prípravu a upratanie.', 'Allow time to set up and clear the space within your slot.')}</p></article>
</div>
<button id="back">${t('Späť k rezervácii', 'Back to booking')} ↑</button></details>
<footer>${t('Fiktívny ateliér. Skúšobná rezervácia zablokuje čas na 10 minút. Bez platby a osobných údajov.', 'Fictional studio. Demo bookings hold a slot for 10 minutes. No payment or personal details.')}</footer>`;
let active = null,
  pending = null,
  opening = null,
  week = 0,
  day = '',
  hours = 2,
  start = 8,
  setup = 15,
  wrap = 15,
  busy = false,
  online = false,
  offset = 0,
  serial = 0,
  selectedPlan = false;

const current = () => ({ day, start, hours, setup, wrap });
const slots = (d) => available(opening, d, hours);
const currentWeek = () =>
  Array.from({ length: 7 }, (_, i) => shift(opening.today, week * 7 + i + 1));
const maxWeek = () => Math.floor(opening.days / 7) - 1;
const selected = () => !!active || slots(day).includes(start);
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
      item &&
      /^\d{4}-\d{2}-\d{2}$/.test(item.day) &&
      shift(item.day, 0) === item.day &&
      durations.includes(item.hours) &&
      starts(item.hours).includes(item.start) &&
      /^[a-f0-9]{32}$/.test(item.code)
    ) {
      return {
        day: item.day,
        start: item.start,
        hours: item.hours,
        code: item.code,
        setup: setupMinutes.includes(item.setup) ? item.setup : 15,
        wrap: wrapMinutes.includes(item.wrap) ? item.wrap : 15,
      };
    }
  } catch {}
  return null;
}

function confirmHold(item) {
  pending = null;
  active = item;
  remember(item);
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
  const description = closed(d)
    ? t('zatvorené', 'closed')
    : t('voľné začiatky', 'available starts') + ' ' + free.length;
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
  const blocked = !slots(day).includes(s) ? t(', nedostupné', ', unavailable') : '';
  btn.setAttribute('aria-label', span(s, hours) + blocked);
  btn.onclick = () => {
    start = s;
    draw();
    buttonFor('start', start).focus({ preventScroll: true });
  };
  return btn;
}

function showProblem() {
  const allFull = currentWeek().every((d) => !slots(d).length);
  const options = alternatives(opening, day, start, hours);
  $('#problem').textContent = !inside(opening, day)
    ? t('Tento dátum je už mimo kalendára.', 'This date is outside the booking window.')
    : allFull
      ? t('Na tento týždeň nie je voľný termín.', 'No sessions available this week.')
      : span(start, hours) + t(' už nie je voľný termín.', ' is unavailable.');
  $('#options').replaceChildren();
  if (!options.length) {
    $('#options').textContent = t(
      'Skúste kratší prenájom alebo obnovte kalendár.',
      'Try a shorter session or refresh the calendar.'
    );
  }
  for (const option of options) {
    const btn = document.createElement('button');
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
  setText($('#selected'), long(day));
  setText($('#timezone'), bratislava(day));
  $('#times').replaceChildren(...starts(hours).map(timeButton));
  $('#recovery').hidden = wide || selected();
  if (!wide && !selected()) showProblem();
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
      prices[hours] +
      ' €. ' +
      phaseNames[1] +
      ' ' +
      parts[1].duration +
      ' min.'
  );
}

function draw() {
  if (!opening) return;
  $('#choose').hidden = !!active;
  $('#success').hidden = $('#confirmed').hidden = !active;
  $('#refresh').disabled = busy;
  if (active) {
    setText($('#receipt span'), formatted(day));
    setText($('#receipt span:last-child'), span(start, hours) + ' · ' + prices[hours] + ' €');
    $('#cancel').disabled = $('#calendar').disabled = $('#print').disabled = busy;
    countdown();
  } else showCalendar();
  $('#programme').hidden = wide || !selected();
  if (selected()) showPlan();
  $('#submit').hidden = wide || !!active || !selected();
  $('#submit').disabled = wide || !online || busy || !selected();
  $('#submit').textContent = busy
    ? t('Čakajte…', 'Please wait…')
    : t('Rezervovať na skúšku', 'Reserve demo slot') + ' · ' + prices[hours] + ' €  ↗';
}
function countdown() {
  if (!active?.until) return;
  const seconds = Math.max(0, Math.ceil(active.until - (Date.now() / 1000 + offset)));
  $('#expires').textContent =
    t('Čas do uvoľnenia', 'Time remaining') +
    '  ' +
    Math.floor(seconds / 60) +
    ':' +
    String(seconds % 60).padStart(2, '0');
  if (!seconds && !busy) {
    confirmHold(null);
    online = false;
    if (!inside(opening, day)) chooseWeek(0);
    draw();
    sync(t('Čas rezervácie uplynul.', 'Hold expired.'));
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
  const restoreFocus = document.activeElement?.closest('#success,#confirmed');
  try {
    const res = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw Error();
    const data = await res.json();
    if (version !== serial) return;
    if (
      data.days !== 42 ||
      !Number.isSafeInteger(data.now) ||
      !Array.isArray(data.busy) ||
      shift(data.today, 0) !== data.today
    )
      throw Error('invalid calendar');
    offset = data.now - Date.now() / 1000;
    opening = data;
    const owner = active || pending;
    if (owner) {
      const keep = await post('check', owner);
      if (version !== serial) return;
      if (keep.until) confirmHold({ ...owner, until: keep.until });
      else {
        confirmHold(null);
        message = t('Rezervácia už nie je aktívna.', 'This hold is no longer active.');
        if (!inside(opening, day)) day = '';
      }
    }
    online = true;
    if (!day) chooseWeek(0);
    else week = Math.max(0, Math.min(maxWeek(), asWeek(opening, day)));
    note(
      message ||
        (active
          ? t('Rezerváciu môžete uvoľniť aj skôr.', 'You can release your slot early.')
          : t('Skúšobná rezervácia na 10 minút. Bez platby.', '10-minute demo hold. No payment.'))
    );
  } catch {
    if (version !== serial) return;
    online = false;
    if (opening && !day) chooseWeek(0);
    note(
      pending
        ? t(
            'Výsledok nepoznáme. Obnovte kalendár na kontrolu.',
            'Hold unconfirmed. Refresh the calendar to check.'
          )
        : messageError,
      'error'
    );
  }
  draw();
  if (restoreFocus && !active) $('#choose h2').focus();
}

async function change(action) {
  if (busy || !opening || (action === 'book' && (!online || !selected() || active))) return;
  serial++;
  busy = true;
  draw();
  const item = active || {
    ...current(),
    code: Array.from(crypto.getRandomValues(new Uint8Array(16)))
      .map((x) => x.toString(16).padStart(2, '0'))
      .join(''),
  };
  if (action === 'book') {
    // A tab reload can recover an acknowledged write whose response was lost.
    pending = item;
    remember(item);
  }
  let message = '';
  try {
    const res = await post(action, item);
    if (res.until) confirmHold({ ...item, until: res.until });
    else {
      confirmHold(null);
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
      confirmHold(recovered.until ? { ...item, until: recovered.until } : null);
      if (!recovered.until && action === 'book')
        message = t('Termín sa nepodarilo rezervovať.', 'The slot could not be held.');
    } catch {
      pending = item;
      active = null;
      online = false;
      busy = false;
      note(
        t(
          'Výsledok nepoznáme. Obnovte kalendár na kontrolu.',
          'Hold unconfirmed. Refresh the calendar to check.'
        ),
        'error'
      );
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
  if (active) $('#success h2').focus();
  else if (!online) $('#refresh').focus();
  else if (!selected()) $('#problem').focus();
  else buttonFor('start', start)?.focus();
}

$('#range').onclick = () => {
  setWide(!wide);
  draw();
  if (wide) $('#hour').focus();
};
$('#filters').onchange = draw;
$('#choose').addEventListener('keydown', (event) => {
  if (wide && event.key === 'Escape') {
    setWide(false);
    draw();
    $('#range').focus();
  }
});

$('#submit').onclick = () => change('book');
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
  $(active ? '#success h2' : '#choose h2').focus();
};
$('#print').onclick = () => window.print();
$('#calendar').onclick = () => {
  if (!active) return;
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
