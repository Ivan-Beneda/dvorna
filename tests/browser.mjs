import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createRequire } from 'node:module';
import { launchStudio } from './fixture.mjs';
import { available, shift } from '../web/booking.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
let fixture,
  browser,
  base,
  audits = 0;
const errors = [],
  external = [];
before(async () => {
  fixture = await launchStudio();
  base = fixture.base;
  console.log('Browser fixture', fixture.name);
  browser = await chromium.launch({
    channel: process.env.CHANNEL,
    args: ['--disable-gpu', '--disable-accelerated-video-decode', '--disable-background-networking'],
  });
});

after(async () => {
  await browser?.close();
  await fixture?.stop();
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log('Axe checks passed', audits);
});

async function fresh(lang, width, prepare, touch = false) {
  const page = await browser.newPage({
    viewport: { width, height: 860 },
    isMobile: touch,
    hasTouch: touch,
    timezoneId: lang === 'sk' ? 'America/Los_Angeles' : 'Asia/Tokyo',
  });
  page.setDefaultTimeout(7500);
  page.on('pageerror', (err) => errors.push(err.message));
  await page.addInitScript({ path: require.resolve('axe-core/axe.min.js') });
  await page.route('**/*', (route) => {
    const address = new URL(route.request().url());
    if (address.origin !== new URL(base).origin) {
      external.push(address.hostname);
      return route.abort();
    }
    return route.continue();
  });
  if (prepare) await prepare(page);
  await page.goto(base + '?lang=' + lang);
  await ready(page);
  assert.equal(await page.getAttribute('html', 'lang'), lang);
  return page;
}

const ready = async (page) => {
  await page.locator('body[data-ready="true"]').waitFor();
  await page.evaluate(() => document.fonts.ready);
};
const enter = (page, selector) => page.locator(selector).press('Enter');
const read = (page, selector) => page.locator(selector).innerText();
async function audit(page) {
  const report = await page.evaluate(async () => {
    const rules = await window.axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    const ids = [...document.querySelectorAll('[id]')].map((e) => e.id);
    return {
      violations: rules.violations.map((v) => [v.id, v.nodes[0].target]),
      overflow: [document.documentElement, ...document.querySelectorAll('dialog[open]')].some(
        (el) => el.scrollWidth > el.clientWidth + 1
      ),
      ids: ids.length === new Set(ids).size,
    };
  });
  assert.deepEqual(report, { violations: [], overflow: false, ids: true });
  audits++;
}
async function download(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), enter(page, selector)]);
  const stream = await file.createReadStream();
  const parts = [];
  for await (const chunk of stream) parts.push(chunk);
  return Buffer.concat(parts);
}

const focus = (p, selector) => p.evaluate((s) => document.activeElement.matches(s), selector);
async function ordinary(p, index = 0) {
  const button = p.locator('#dates button:enabled:not([data-pause])').nth(index);
  const day = await button.getAttribute('data-day');
  await button.press('Enter');
  return day;
}
const availability = async () => (await fetch(base + 'api/booking')).json();
const choose = async (p, start, hours) => {
  await enter(p, '[data-h="' + hours + '"]');
  await enter(p, '[data-start="' + start + '"]');
};

for (const [lang, width] of [
  ['sk', 1366],
  ['en', 375],
  ['sk', 288],
  ['en', 780],
]) {
  test(lang + ' ' + width + ' px · keyboard calendar, full range and studio plan', async () => {
    const p = await fresh(lang, width);
    await audit(p);
    const chosen = '#dates [aria-pressed=true]';
    const day = await p.getAttribute(chosen, 'data-day');
    const view = await availability();
    const next = [7, 14].map((n) => shift(day, n)).find((d) => available(view, d, 2).length);
    await p.press(chosen, 'ArrowDown');
    assert.equal(await p.getAttribute(chosen, 'data-day'), next);
    assert.ok(await focus(p, chosen));
    await p.press(chosen, 'ArrowUp');
    assert.equal(await p.getAttribute(chosen, 'data-day'), day);
    await p.press(chosen, 'End');
    assert.equal(
      await p.getAttribute(chosen, 'data-day'),
      await p.locator('#dates button:enabled').last().getAttribute('data-day')
    );
    await p.press(chosen, 'Home');
    assert.equal(await p.getAttribute(chosen, 'data-day'), day);
    await ordinary(p);
    await choose(p, 10, 4);
    await enter(p, '#range');
    assert.equal(await p.locator('#dates button').count(), 42);
    const expected = 36 - view.exceptions.filter((r) => r[2] === 12).length;
    assert.equal(await p.locator('#dates button:enabled').count(), expected);
    assert.equal(await p.locator('#dates button[tabindex="0"]').count(), 1);
    await p.keyboard.press('Escape');
    assert.ok(await focus(p, '#range'));
    assert.equal(await p.getAttribute('[data-start="10"]', 'aria-pressed'), 'true');
    await enter(p, '#range');
    await p.selectOption('#hour', '14');
    await p.check('#weekends');
    assert.equal(await p.locator('#dates button').count(), 12);
    await audit(p);
    await p.press('#dates [tabindex="0"]', 'Home');
    await p.keyboard.press('ArrowDown');
    const target = await p.locator('#dates button').nth(4).getAttribute('data-day');
    assert.ok(await focus(p, '[data-day="' + target + '"]'));
    await p.keyboard.press('Enter');
    assert.equal(await p.getAttribute('[data-start="14"]', 'aria-pressed'), 'true');
    await enter(p, '#adjust');
    await p.selectOption('#setup', '45');
    await p.selectOption('#wrap', '30');
    assert.equal(await read(p, '#phases li:nth-child(2) small'), '14:45–17:30');
    await p.press('#wrap', 'Escape');
    assert.ok(await focus(p, '#adjust'));
    await enter(p, '#switch');
    assert.ok(await p.isVisible('#plan'));
    await enter(p, '#about');
    assert.ok(await focus(p, '#details summary'));
    await audit(p);
    await enter(p, '#back');
    assert.ok(await focus(p, '#choose h2'));
    await p.close();
  });
}

test('two sessions, incompatible durations, explicit alternative, calendar and release', async () => {
  const a = await fresh('sk', 1366);
  const b = await fresh('en', 375);
  await ordinary(a);
  await ordinary(b);
  await choose(a, 10, 4);
  await choose(b, 12, 2);
  await enter(a, '#adjust');
  await a.selectOption('#setup', '30');
  await a.selectOption('#wrap', '45');
  await enter(a, '#adjust');
  await enter(a, '#submit');
  await a.waitForSelector('#success');
  assert.ok(await focus(a, '#success h2'));
  const [response] = await Promise.all([
    b.waitForResponse((response) => response.status() === 409),
    enter(b, '#submit'),
  ]);
  assert.equal(new URL(response.url()).pathname, '/api/booking');
  await b.waitForSelector('#recovery');
  assert.ok(await focus(b, '#problem'));
  assert.ok(await b.isHidden('#submit'));
  assert.equal(await b.locator('#options button').count(), 2);
  await audit(b);
  await enter(b, '#options button:first-child');
  assert.equal(await b.getAttribute('[data-start="14"]', 'aria-pressed'), 'true');
  assert.ok(await focus(b, '[data-start="14"]'));
  const publicView = await (await fetch(base + 'api/booking')).json();
  assert.equal(publicView.busy.length, 1);
  assert.equal(publicView.busy[0].length, 3);
  assert.equal(publicView.busy[0][1], 10);
  await a.reload();
  await ready(a);
  await a.waitForSelector('#success');
  assert.equal(await read(a, '#phases li:nth-child(2) small'), '10:30–13:15');
  const ics = (await download(a, '#calendar')).toString('utf8').replace(/\r\n /g, '');
  assert.match(ics, /10:30–13:15 Fotenie/);
  assert.doesNotMatch(ics, /[0-9a-f]{32}/);
  const pdf = await a.pdf({ format: 'A4', printBackground: true });
  assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length, 1);
  await audit(a);
  await enter(a, '#cancel');
  await a.waitForSelector('#choose');
  assert.ok(await focus(a, '[data-start="10"]'));
  assert.equal((await (await fetch(base + 'api/booking')).json()).busy.length, 0);
  await a.close();
  await b.close();
});

test('missing booking response can be recovered through a private status check', async () => {
  let lost = false;
  const p = await fresh('en', 390, (page) =>
    page.route('**/api/booking', async (route) => {
      if (!lost && route.request().postData()?.startsWith('action=book&')) {
        const confirmed = await route.fetch();
        lost = confirmed.status() === 201;
        return route.abort('failed');
      }
      return route.fallback();
    })
  );
  await enter(p, '#submit');
  await p.waitForSelector('#success');
  assert.ok(lost);
  await audit(p);
  await enter(p, '#cancel');
  await p.waitForSelector('#choose');
  await p.close();
});

test('offline start fails closed, then a refresh recovers without a duplicate write', async () => {
  let offline = true;
  const p = await fresh('sk', 320, (page) =>
    page.route('**/api/booking', (route) => (offline ? route.abort('failed') : route.fallback()))
  );
  assert.ok(await p.isDisabled('#submit'));
  assert.equal(await p.getAttribute('#message', 'data-kind'), 'error');
  offline = false;
  await enter(p, '#refresh');
  await p.waitForSelector('#submit:enabled');
  assert.equal((await (await fetch(base + 'api/booking')).json()).busy.length, 0);
  await audit(p);
  await p.close();
});

test('unverified cancellation hides the old confirmation until status is recovered', async () => {
  let offline = false;
  const p = await fresh('en', 768, (page) =>
    page.route('**/api/booking', (route) => (offline ? route.abort('failed') : route.fallback()))
  );
  await enter(p, '#submit');
  await p.waitForSelector('#success');
  offline = true;
  await enter(p, '#cancel');
  await p.waitForSelector('#choose');
  assert.ok(await p.isHidden('#confirmed'));
  assert.ok((await p.isDisabled('#submit')) || (await p.isHidden('#submit')));
  assert.ok(await focus(p, '#refresh'));
  offline = false;
  await enter(p, '#refresh');
  await p.waitForSelector('#success');
  await enter(p, '#cancel');
  await p.waitForSelector('#choose');
  assert.equal((await (await fetch(base + 'api/booking')).json()).busy.length, 0);
  await p.close();
});

const privateSlot = (p) => p.evaluate(() => {
  const data = JSON.parse(sessionStorage.getItem('dv.own.1'));
  if (!data) return null;
  const { day, start, hours, until } = data;
  return { day, start, hours, until };
});
const release = async (p) => {
  await enter(p, '#cancel');
  await p.waitForSelector('#choose');
};
const save = async (p) => {
  await enter(p, '#submit');
  await p.waitForSelector('#success');
  assert.ok(await focus(p, '#success h2'));
};

for (const [lang, width, touch] of [['sk', 320, true], ['en', 1440, false]]) {
  test(lang + ' · inspect all days independently, reschedule, resize and switch language', async () => {
    const p = await fresh(lang, width, undefined, touch);
    const original = await p.getAttribute('#dates [aria-pressed=true]', 'data-day');
    if (touch) await p.tap('#open-diary');
    else await enter(p, '#open-diary');
    assert.equal(await p.locator('#inspect-day option').count(), 42);
    assert.ok(await focus(p, '#inspect-day'));
    const { exceptions } = await availability();
    for (const [d, , length] of exceptions) {
      await enter(p, '[data-jump="' + d + '"]');
      assert.equal(await p.inputValue('#inspect-day'), d);
      assert.equal(await p.getAttribute('#dates [aria-pressed=true]', 'data-day'), original);
      assert.ok(await p.isVisible('#runs [data-state="pause"]'));
      if (length === 12) assert.equal(await p.locator('#runs button').count(), 0);
    }
    const monday = await p.locator('#inspect-day option').evaluateAll((options) =>
      options.find((opt) => new Date(opt.value).getUTCDay() === 1).value);
    await p.selectOption('#inspect-day', monday);
    assert.ok(await p.isVisible('#runs [data-state="closed"]'));
    await enter(p, '#later');
    await enter(p, '#earlier');
    assert.equal(await p.inputValue('#inspect-day'), monday);
    const [pause] = exceptions.find((e) => e[3] === 'equipment');
    await enter(p, '[data-jump="' + pause + '"]');
    assert.equal(await p.inputValue('#inspect-day'), pause);
    await audit(p);
    if (touch) await p.tap('#runs [data-pick="12"]');
    else await enter(p, '#runs [data-pick="12"]');
    assert.ok(await focus(p, '[data-start="12"]'));
    assert.equal(await p.getAttribute('#dates [aria-pressed=true]', 'data-day'), pause);
    assert.ok(await p.isDisabled('[data-start="10"]'));
    assert.equal(await p.locator('#strip [data-state="pause"]').count(), 2);
    await choose(p, 12, 4);
    await save(p);
    const before = await privateSlot(p);
    assert.equal(before.hours, 4);
    assert.equal(await p.locator('#strip [data-state="mine"]').count(), 2);
    await enter(p, '#reschedule');
    assert.ok(await focus(p, '#choose h2'));
    assert.ok(await p.isDisabled('#submit'));
    await enter(p, '[data-h="8"]');
    assert.equal(await read(p, '#delta'), lang === 'sk' ? 'Rozdiel +76 €' : 'Change +€76');
    assert.equal(await p.locator('#strip [data-preview]').count(), 4);
    await Promise.all([
      p.waitForResponse((response) =>
        response.request().postData()?.startsWith('action=check&')),
      enter(p, '#refresh'),
    ]);
    await p.waitForSelector('#submit:enabled');
    assert.equal(await p.getAttribute('[data-h="8"]', 'aria-pressed'), 'true');
    assert.deepEqual(await privateSlot(p), before);
    await audit(p);
    await enter(p, '#range');
    await p.keyboard.press('Escape');
    assert.ok(await focus(p, '#range'));
    await p.keyboard.press('Escape');
    assert.ok(await focus(p, '#reschedule'));
    assert.deepEqual(await privateSlot(p), before);
    await enter(p, '#reschedule');
    await enter(p, '[data-h="8"]');
    await save(p);
    const resized = { ...before, hours: 8 };
    assert.deepEqual(await privateSlot(p), resized);
    assert.deepEqual((await availability()).busy, [[pause, 12, 8]]);
    const ics = (await download(p, '#calendar')).toString('utf8').replace(/\r\n /g, '');
    assert.match(ics, /12:15–19:45/);
    assert.doesNotMatch(ics, /[0-9a-f]{32}/);
    const pdf = await p.pdf({ format: 'A4', printBackground: true });
    assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)?.length, 1);
    await p.click('#language');
    await ready(p);
    assert.equal(await p.getAttribute('html', 'lang'), lang === 'sk' ? 'en' : 'sk');
    assert.deepEqual(await privateSlot(p), resized);
    await audit(p);
    await release(p);
    assert.equal((await availability()).busy.length, 0);
    await p.close();
  });
}

test('competing hold keeps the original; accepting an alternate releases only that original', async () => {
  const a = await fresh('en', 1024);
  const b = await fresh('sk', 390);
  const src = await ordinary(a);
  await choose(a, 8, 4);
  await save(a);
  const original = await privateSlot(a);
  await enter(a, '#reschedule');
  const target = await ordinary(a, 1);
  assert.notEqual(src, target);
  await choose(a, 10, 4);
  await enter(b, '[data-day="' + target + '"]');
  await choose(b, 12, 2);
  await save(b);
  await Promise.all([
    a.waitForResponse((r) => r.status() === 409 && r.request().postData()?.startsWith('action=move&')),
    enter(a, '#submit'),
  ]);
  await a.waitForSelector('#recovery');
  assert.ok(await focus(a, '#problem'));
  assert.ok(await a.isVisible('#original'));
  assert.deepEqual(await privateSlot(a), original);
  assert.deepEqual((await availability()).busy, [[src,8,4],[target,12,2]]);
  await audit(a);
  await enter(a, '#options button:first-child');
  await save(a);
  const changed = await privateSlot(a);
  assert.equal(changed.until, original.until);
  assert.equal(changed.day, target);
  assert.equal(changed.start, 8); // 08–12 is the nearest free four-hour block to 10:00.
  assert.deepEqual((await availability()).busy, [[target,8,4],[target,12,2]]);
  await release(a);
  assert.deepEqual((await availability()).busy, [[target,12,2]]);
  await release(b);
  await a.close();
  await b.close();
});

for (const reload of [false, true]) {
  test('lost move reply recovers by proof' + (reload ? ' after offline reload' : ''), async () => {
    let moves = 0, lookups = 0, offline = false;
    const p = await fresh('sk', 375, (page) =>
      page.route('**/api/booking', async (route) => {
        if (offline) return route.abort('failed');
        const body = route.request().postData() || '';
        if (body.startsWith('action=move&')) {
          moves++;
          const response = await route.fetch();
          assert.equal(response.status(), 200);
          offline = reload;
          return route.abort('failed');
        }
        if (body.startsWith('action=locate&')) lookups++;
        return route.fallback();
      })
    );
    const day = await ordinary(p);
    await choose(p, 8, 4);
    await save(p);
    const before = await privateSlot(p);
    await enter(p, '#reschedule');
    await choose(p, 10, 4);
    await enter(p, '#submit');
    if (reload) {
      await p.waitForSelector('#message[data-kind=error]');
      assert.ok(await focus(p, '#refresh'));
      assert.ok(await p.isHidden('#confirmed'));
      assert.ok(await p.isDisabled('#submit'));
      assert.deepEqual(await privateSlot(p), before);
      offline = false;
      await p.reload();
      await ready(p);
    }
    await p.waitForSelector('#success');
    assert.equal(moves, 1);
    assert.equal(lookups, 1);
    assert.deepEqual(await privateSlot(p), { ...before, start: 10 });
    assert.deepEqual((await availability()).busy, [[day,10,4]]);
    await audit(p);
    await release(p);
    await p.close();
  });
}

async function longerSession(p) {
  const day = await ordinary(p);
  await choose(p, 10, 4);
  await save(p);
  const original = await privateSlot(p);
  assert.deepEqual({ ...original, until: 0 }, { day, start: 10, hours: 4, until: 0 });
  await enter(p, '#reschedule');
  await choose(p, 8, 8);
  await p.waitForSelector('#review');
  return original;
}

for (const [lang, width] of [['sk', 288], ['en', 320], ['sk', 390], ['en', 768], ['sk', 1024], ['en', 1440]]) {
  test(lang + ' ' + width + ' px · compare sessions and keep the original', async () => {
    let moves = 0;
    const touch = width <= 390;
    const p = await fresh(lang, width, async (page) => {
      page.on('request', (r) => { if (r.postData()?.startsWith('action=move&')) moves++; });
    }, touch);
    const original = await longerSession(p);
    const sk = lang === 'sk';
    assert.equal(await read(p, '#from-slot b'), '10:00 – 14:00');
    assert.equal(await read(p, '#to-slot b'), '08:00 – 16:00');
    assert.equal(await read(p, '#from-slot .rate'), sk ? '4 h · 108 €' : '4 h · €108');
    assert.equal(await read(p, '#to-slot .rate'), sk ? '8 h · 184 €' : '8 h · €184');
    assert.equal(await read(p, '#delta'), sk ? 'Rozdiel +76 €' : 'Change +€76');
    assert.match(await read(p, '#move-time'), sk ? /^Zostáva \d\d:\d\d$/ : /^\d\d:\d\d left on this hold$/);
    assert.ok(await p.isVisible('#deadline'));
    await p.locator('#submit').evaluate((button) => button.scrollIntoView({ block: 'center' }));
    await p.focus('#submit');
    const fits = await p.evaluate(() => {
      const nodes = ['#review', '#keep', '#submit'].map((s) => document.querySelector(s));
      return nodes.every((el) => {
        const { top, bottom, left, right, height } = el.getBoundingClientRect();
        return height >= 40 && top >= 0 && bottom <= innerHeight && left >= 0 && right <= innerWidth &&
          el.scrollWidth <= el.clientWidth + 1;
      });
    });
    assert.ok(fits);
    const session = await p.context().newCDPSession(p);
    const { nodes } = await session.send('Accessibility.getFullAXTree');
    await session.detach();
    const button = nodes.find((x) => x.role?.value === 'button' &&
      x.properties?.some(({ name, value }) => name === 'focused' && value.value));
    const description = button?.description?.value;
    assert.ok(description.includes('10:00 – 14:00') && description.includes('08:00 – 16:00'));
    assert.ok(description.includes(sk ? '+76 €' : '+€76'));
    assert.ok(description.includes(await read(p, '#deadline')));
    assert.equal(nodes.filter((x) => !x.ignored && x.role?.value === 'timer').length, 1);
    await audit(p);
    await p.keyboard.press('Shift+Tab');
    assert.ok(await focus(p, '#keep'));
    if (touch) await p.tap('#keep');
    else await p.keyboard.press('Enter');
    assert.ok(await focus(p, '#reschedule'));
    assert.deepEqual(await privateSlot(p), original);
    assert.equal(moves, 0);
    await enter(p, '#reschedule');
    await choose(p, 10, 2);
    assert.equal(await read(p, '#delta'), sk ? 'Rozdiel −44 €' : 'Change −€44');
    await choose(p, 8, 4);
    assert.equal(await read(p, '#delta'), sk ? 'Rovnaká cena' : 'Same price');
    const other = await ordinary(p, 1);
    assert.notEqual(other, original.day);
    assert.notEqual(await read(p, '#from-slot .date'), await read(p, '#to-slot .date'));
    await save(p);
    assert.equal(moves, 1);
    assert.deepEqual(await privateSlot(p), { ...original, day: other, start: 8 });
    await release(p);
    await p.close();
  });
}

test('another session occupies only the extension before confirmation', async () => {
  const a = await fresh('sk', 390, undefined, true);
  const b = await fresh('en', 1024);
  const original = await longerSession(a);
  await enter(b, '[data-day="' + original.day + '"]');
  await choose(b, 8, 2);
  await save(b);
  await Promise.all([
    a.waitForResponse((r) => r.status() === 409 && r.request().postData()?.startsWith('action=move&')),
    a.tap('#submit'),
  ]);
  await a.waitForSelector('#retained');
  assert.match(await read(a, '#still-held'), /10:00 – 14:00/);
  assert.ok(await a.isHidden('#review'));
  assert.ok(await a.isHidden('#submit'));
  assert.ok(await focus(a, '#problem'));
  assert.deepEqual(await privateSlot(a), original);
  assert.deepEqual((await availability()).busy, [[original.day, 8, 2], [original.day, 10, 4]]);
  await audit(a);
  await a.tap('#keep');
  assert.ok(await a.isVisible('#success'));
  assert.deepEqual(await privateSlot(a), original);
  await release(a);
  assert.deepEqual((await availability()).busy, [[original.day, 8, 2]]);
  await release(b);
  await a.close();
  await b.close();
});

test('a stale change after release in another tab cannot create a fresh booking', async () => {
  const a = await fresh('en', 390);
  const original = await longerSession(a);
  // A second tab with the same private session. Use only its own synthetic
  // local fixture. No proof is printed or placed in a URL.
  const b = await fresh('en', 768);
  await b.evaluate((record) => sessionStorage.setItem('dv.own.1', record),
    await a.evaluate(() => sessionStorage.getItem('dv.own.1')));
  await b.reload();
  await ready(b);
  assert.deepEqual(await privateSlot(b), original);
  await release(b);
  await Promise.all([
    a.waitForResponse((r) => r.status() === 404 && r.request().postData()?.startsWith('action=move&')),
    enter(a, '#submit'),
  ]);
  await a.waitForSelector('#expired');
  assert.ok(await focus(a, '#elapsed'));
  assert.ok(await a.isHidden('#review'));
  assert.ok(await a.isHidden('#submit'));
  assert.ok(await a.isDisabled('#submit'));
  assert.equal(await privateSlot(a), null);
  await a.keyboard.press('Enter');
  assert.deepEqual((await availability()).busy, []);
  await audit(a);
  await enter(a, '#restart');
  assert.ok(await focus(a, '#choose h2'));
  assert.ok(await a.isEnabled('#submit'));
  assert.deepEqual((await availability()).busy, []);
  await a.close();
  await b.close();
});

test('timers tick outside live announcements and an offline refresh cannot authorize a move', async () => {
  let offline = false;
  const p = await fresh('sk', 320, (page) =>
    page.route('**/api/booking', (r) => offline ? r.abort('failed') : r.fallback()));
  const original = await longerSession(p);
  const first = await read(p, '#move-time');
  await p.evaluate(() => {
    window.announced = [];
    const observer = new MutationObserver((rows) => {
      window.announced.push(...rows.map((r) => r.target.textContent));
    });
    const regions = '[role=status], [role=alert], [aria-live=polite], [aria-live=assertive]';
    for (const el of document.querySelectorAll(regions))
      observer.observe(el, { childList: true, subtree: true, characterData: true });
  });
  await p.waitForFunction((initial) => document.querySelector('#move-time').innerText !== initial, first);
  assert.deepEqual(await p.evaluate(() => window.announced), []);
  await p.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  assert.equal(await p.getAttribute('#move-time', 'aria-live'), 'off');
  assert.equal(await p.getAttribute('#move-time', 'role'), 'timer');
  assert.equal(await p.getAttribute('#notice', 'role'), 'status');
  await audit(p);
  offline = true;
  await enter(p, '#refresh');
  await p.waitForSelector('#message[data-kind=error]');
  assert.ok(await p.isDisabled('#submit'));
  assert.ok(await p.isDisabled('#keep'));
  assert.deepEqual(await privateSlot(p), original);
  offline = false;
  await enter(p, '#refresh');
  await p.waitForSelector('#submit:enabled');
  assert.deepEqual(await privateSlot(p), original);
  await enter(p, '#keep');
  await release(p);
  await p.close();
});


test('a failed attempt stays visible even when the requested interval is still free', async () => {
  let moves = 0;
  const p = await fresh('en', 375, (page) =>
    page.route('**/api/booking', (r) => {
      if (r.request().postData()?.startsWith('action=move&') && ++moves === 1)
        return r.abort('failed');
      return r.fallback();
    }));
  const original = await longerSession(p);
  await enter(p, '#submit');
  await p.waitForSelector('#message[data-kind=error]');
  assert.match(await read(p, '#message'), /Change not saved/);
  assert.ok(await focus(p, '#submit'));
  assert.equal(moves, 1);
  assert.deepEqual(await privateSlot(p), original);
  assert.deepEqual((await availability()).busy, [[original.day, 10, 4]]);
  await audit(p);
  await save(p);
  assert.equal(moves, 2);
  assert.deepEqual(await privateSlot(p), { ...original, start: 8, hours: 8 });
  await release(p);
  await p.close();
});

test('refresh discovers a competing hold without replacing the requested time', async () => {
  const a = await fresh('en', 390);
  const b = await fresh('sk', 390);
  const original = await longerSession(a);
  await enter(b, '[data-day="' + original.day + '"]');
  await choose(b, 14, 2);
  await save(b);
  await a.focus('#submit');
  const refresh = () => a.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await refresh();
  await a.waitForSelector('#recovery');
  assert.ok(await focus(a, '#problem'));
  assert.ok(await a.isHidden('#submit'));
  assert.deepEqual(await privateSlot(a), original);
  await a.focus('#options button:first-child');
  const label = await read(a, '#options button:first-child');
  await Promise.all([a.waitForResponse((r) => r.request().postData()?.startsWith('action=check&')), refresh()]);
  await a.waitForFunction((text) => document.activeElement?.textContent === text, label);
  await release(b);
  await refresh();
  await a.waitForSelector('#review');
  assert.equal(await read(a, '#to-slot b'), '08:00 – 16:00');
  assert.deepEqual(await privateSlot(a), original);
  await enter(a, '#keep');
  await release(a);
  await b.close();
  await a.close();
});

if (process.env.DVORNA_WAIT === '1') {
  test('natural ten-minute expiry during review, including the final warnings', { timeout: 660000 }, async () => {
    const p = await fresh('sk', 390, undefined, true);
    const original = await longerSession(p);
    await p.focus('#submit');
    await p.evaluate(() => {
      const region = document.querySelector('#notice');
      window.warnings = [];
      const observer = new MutationObserver(() => {
        if (region.textContent) window.warnings.push(region.textContent);
      });
      observer.observe(region, { childList: true, subtree: true, characterData: true });
    });
    await p.waitForSelector('#restart:enabled', { timeout: 635000 });
    const actual = await availability();
    assert.ok(actual.now >= original.until);
    assert.deepEqual(actual.busy, []);
    assert.deepEqual(await p.evaluate(() => window.warnings), [
      'Zostáva najviac minúta.',
      'Zostáva najviac 20 sekúnd.',
    ]);
    assert.ok(await focus(p, '#elapsed'));
    assert.equal(await read(p, '#elapsed'), 'Čas rezervácie uplynul.');
    assert.ok(await p.isHidden('#submit'));
    assert.ok(await p.isDisabled('#submit'));
    assert.equal(await privateSlot(p), null);
    await p.keyboard.press('Enter');
    await audit(p);
    await p.tap('#restart');
    assert.ok(await p.isVisible('#choose'));
    assert.deepEqual((await availability()).busy, []);
    await p.close();
  });
}
