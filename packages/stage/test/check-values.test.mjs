// L8 and S4 (the rc.9 review): a dip or rest value the stage cannot read was dropped silently (`dip: 2`,
// `rest: 'yes'`), and a deck's `guard: 'hold'` turned off the watchdog for a whole talk. The check's `bad-value`
// rule (a warning) says so; the stage takes 'hold' from the address only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkStage } from '../bin/check.mjs';

const space = { stations: [{ id: 'hub', pos: [0, 0, 0], look: { dist: 9 }, objects: [] }] };
const run = (slide, head = []) => checkStage({ space, deck: ['---', 'stage:', '  palette: blue', ...head, 'space: { at: hub }', '---', '', '---', slide, '---', ''].join('\n') });
const bad = (r) => r.issues.filter((p) => p.code === 'bad-value');

test('L8: a dip or a rest the stage cannot read is a bad-value warning naming the slide', () => {
  for (const s of ['space: { at: hub, dip: 2 }', 'space: { at: hub, dip: yes }', 'space: { at: hub, dip: { down: -1 } }', 'space: { at: hub, dip: { down: 0.5, hold: x } }', 'space: { at: hub, dip: { donw: 0.5 } }']) {
    const b = bad(run(s));
    assert.equal(b.length, 1, s);
    assert.equal(b[0].level, 'warning');
    assert.equal(b[0].slide, 2);
    assert.match(b[0].msg, /space\.dip/);
  }
  for (const s of ['space: { at: hub, rest: yes }', 'space: { at: hub, rest: -2 }', 'space: { at: hub, rest: [1] }']) {
    const b = bad(run(s));
    assert.equal(b.length, 1, s);
    assert.match(b[0].msg, /space\.rest/);
  }
  for (const s of ['space: { at: hub, dip: true }', 'space: { at: hub, dip: false }', 'space: { at: hub, dip: { down: 0.7, hold: 0.9 } }', 'space: { at: hub, rest: true }', 'space: { at: hub, rest: 1.5 }', 'space: { at: hub, rest: 0 }'])
    assert.deepEqual(bad(run(s)), [], s);
});

test('S4: a deck\'s guard: hold is a bad-value warning (it would keep the watchdog off for the talk), and so is watchdog: false', () => {
  const hold = bad(run('space: { at: hub }', ['  options: { guard: hold }']));
  assert.equal(hold.length, 1);
  assert.match(hold[0].msg, /stage\.options\.guard: hold/);
  assert.match(hold[0].msg, /\?stage-guard=hold/);
  const dog = bad(run('space: { at: hub }', ['  options: { watchdog: false }']));
  assert.equal(dog.length, 1);
  assert.match(dog[0].msg, /watchdog/);
  assert.deepEqual(bad(run('space: { at: hub }', ['  options: { guard: false }'])), []);
});

test('S4: the stage takes guard: hold from the address only; a deck\'s is read as the guard on', () => {
  const vue = readFileSync(new URL('../components/Stage.vue', import.meta.url), 'utf8');
  assert.match(vue, /if \(OPTIONS\.guard === 'hold'\) \{/);
  assert.match(vue, /OPTIONS\.guard = true/);
});
