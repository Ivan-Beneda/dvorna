import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { delimiter } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline';
import { available, shift } from '../web/booking.js';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../', import.meta.url));
const classpath = [process.env.DVORNA_CLASSES || 'build', 'lib/sqlite-jdbc-3.51.1.0.jar'].join(
  delimiter
);
let server,
  ended,
  browser,
  base,
  audits = 0;
const errors = [],
  external = [];
before(async () => {
  server = spawn(
    'java',
    [
      '-Djava.io.tmpdir=' + (process.env.DVORNA_TEMP || tmpdir()),
      '-cp',
      classpath,
      'StudioTest',
      'browser',
    ],
    { cwd: root, windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] }
  );
  ended = once(server, 'exit');
  const lines = createInterface({ input: server.stdout });
  [base] = await Promise.race([once(lines, 'line'), ended.then(() => [])]);
  lines.close();
  assert.match(base, /^http:\/\/127\.0\.0\.1:\d+\/$/);
  browser = await chromium.launch({
    channel: process.env.CHANNEL,
    args: ['--disable-gpu', '--disable-accelerated-video-decode', '--disable-background-networking'],
  });
});

after(async () => {
  await browser?.close();
  if (server && server.exitCode === null) server.stdin.end('x');
  if (ended) assert.equal((await ended)[0], 0);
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
    assert.match(await read(p, '#delta'), /\+76/);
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
