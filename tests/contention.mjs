import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { launchStudio } from './fixture.mjs';
import { closed, shift, validCalendar } from '../web/booking.js';

test('one timetable under competing bookings, edits and retries over HTTP', async (t) => {
  const { base, stop, name } = await launchStudio();
  t.after(stop);
  const api = base + 'api/booking';
  const client = () => randomBytes(16).toString('hex');
  const slot = (day, start = 10, hours = 4) => ({ day, start, hours });
  let calls = 0;
  async function view() {
    calls++;
    const response = await fetch(api);
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.ok(validCalendar(data));
    assert.deepEqual(Object.keys(data).sort(), ['busy', 'days', 'exceptions', 'now', 'today']);
    return data;
  }
  async function post(action, owner, target) {
    const { day, start, hours, code, until } = owner;
    const fields = action === 'locate' ? { action, code, until } : { action, day, start, hours, code };
    if (action === 'move') {
      Object.assign(fields, { to: target.day, at: target.start, duration: target.hours, until });
    }
    calls++;
    const result = await fetch(api, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-Studio-Action': '1' },
      body: new URLSearchParams(fields).toString(),
      signal: AbortSignal.timeout(12000),
    });
    const data = await result.json();
    assert.ok(!JSON.stringify(data).includes(code));
    return { status: result.status, data };
  }
  const reserve = async (target) => {
    const owner = { ...target, code: client() };
    const accepted = await post('book', owner);
    assert.equal(accepted.status, 201);
    return { ...owner, until: accepted.data.until };
  };
  const verify = async (owner, target = owner) => {
    const result = await post('locate', owner);
    assert.equal(result.status, 200);
    assert.deepEqual(result.data, { ...slot(target.day, target.start, target.hours), until: owner.until });
  };
  const cancel = async (owner) => assert.equal((await post('cancel', owner)).status, 200);
  const race = (responses, status) => {
    const winners = responses.filter((r) => r.status === status);
    assert.equal(winners.length, 1);
    assert.equal(responses.filter((r) => r.status === 409).length, responses.length - 1);
    return responses.indexOf(winners[0]);
  };
  const first = await view();
  assert.deepEqual(first.busy, []);
  const dates = Array.from({ length: first.days }, (_, i) => shift(first.today, i + 1))
    .filter((d) => !closed(d) && !first.exceptions.some(([date]) => date === d));
  assert.ok(dates.length > 24);
  const destination = slot(dates[0], 8, 8);
  const contenders = dates.slice(1, 25).map((_, i) => ({
    ...(i % 2 ? destination : slot(destination.day)), code: client(),
  }));
  const booked = await Promise.all(contenders.map((row) => post('book', row)));
  const winner = race(booked, 201);
  const firstOwner = { ...contenders[winner], until: booked[winner].data.until };
  const retry = await post('book', firstOwner);
  assert.equal(retry.status, 200);
  assert.equal(retry.data.until, firstOwner.until);
  assert.equal((await post('cancel', { ...firstOwner, code: client() })).status, 404);
  assert.equal((await view()).busy.length, 1);
  await cancel(firstOwner);

  const owners = await Promise.all(dates.slice(1, 25).map((d) => reserve(slot(d))));
  const changed = await Promise.all(owners.map((o) => post('move', o, destination)));
  const index = race(changed, 200);
  assert.deepEqual(changed[index].data, { ...destination, until: owners[index].until });
  assert.deepEqual(await post('move', owners[index], destination), changed[index]);
  assert.equal((await view()).busy.length, 24);
  const current = owners.map((o, i) => i === index ? { ...o, ...destination } : o);
  await Promise.all(current.map((o) => verify(o)));
  await Promise.all(current.map(cancel));
  assert.deepEqual((await view()).busy, []);

  const original = await reserve(slot(dates[1]));
  const mixed = await Promise.all([
    post('move', original, destination),
    ...contenders.slice(1).map((r) => post('book', r)),
  ]);
  const accepted = mixed.filter(({ status }) => status === 201 || status === 200);
  assert.equal(accepted.length, 1);
  assert.equal(mixed.filter(({ status }) => status === 409).length, 23);
  const moved = mixed[0].status === 200;
  await verify(original, moved ? destination : original);
  assert.equal((await view()).busy.length, moved ? 1 : 2);
  await cancel(moved ? { ...original, ...destination } : original);

  if (!moved) await cancel(contenders[mixed.indexOf(accepted[0])]);
  assert.deepEqual((await view()).busy, []);
  const same = await reserve(slot(dates[2]));
  const blocked = first.exceptions.find(([, , length]) => length === 12);
  assert.equal((await post('move', same, slot(blocked[0]))).status, 409);
  assert.equal((await post('move', { ...same, until: same.until + 1 }, slot(dates[3]))).status, 404);
  await verify(same);
  const targets = [slot(dates[3]), slot(dates[4])];
  const edits = await Promise.all(targets.map((target) => post('move', same, target)));
  assert.deepEqual(edits.map((r) => r.status).sort(), [200, 404]);
  const finalSlot = targets[edits.findIndex((r) => r.status === 200)];
  await verify(same, finalSlot);
  await cancel({ ...same, ...finalSlot });
  assert.deepEqual((await view()).busy, []);
  console.log(name, calls, 'requests, three 24-way races, one two-tab race');
});
