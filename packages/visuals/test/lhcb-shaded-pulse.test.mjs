// lhcb-shaded's `pulse`: the detector's crossing follows the collision named on the bus: its start, a crossing a cue
// moved (`retime`), a run held past its crossing (`held`) and let go. No data and no GPU: the crossing is read
// through the builder's `api.crossing()` before any grain is drawn.
import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../lib/manifest.mjs';

const url = (p) => pathToFileURL(join(ROOT, p)).href;
register(url('test/helpers/stage-hooks.mjs'), { data: { stub: url('test/helpers/stage-stub.mjs'), three: import.meta.resolve('three') } });
globalThis.window ??= new EventTarget();   // the collision bus (lib/bus.js) says its steps on window
globalThis.addEventListener ??= () => {};
globalThis.fetch = () => new Promise(() => {});   // the data never arrives: the builder stands without grains
globalThis.removeEventListener ??= () => {};
const { install } = await import('../lhcb-shaded/builder.js');
const { bus } = await import('../lib/bus.js');

function detector() {
  let build = null;
  install((type, b) => { build = b; });
  const obj = build({ type: 'lhcb-shaded', name: 'det', pos: [0, 0, 0], pulse: 'crossing' }, { tier: 0, budget: 300000, asset: (p) => p, helpers: {} });
  return { obj, u: { uCrossT: { get value() { return obj.api.crossing() ?? 1e9; } } } };
}

test('lhcb-shaded pulse: start, a moved crossing, a held run and its release', () => {
  const { obj, u } = detector();
  obj.update(1);
  assert.ok(u.uCrossT.value > 1e8, 'no crossing before a start');
  bus.emit('held', { name: 'crossing', at: 1, elapsed: 3.05, cross: 1.27 });
  obj.update(1.1);
  assert.ok(u.uCrossT.value > 1e8, 'held short of a crossing never announced: dark');
  bus.emit('start', { name: 'crossing', at: 2, cross: 5.32 });
  assert.equal(u.uCrossT.value, 5.32);
  bus.emit('retime', { name: 'other', cross: 9 });
  assert.equal(u.uCrossT.value, 5.32, 'another collision\'s retime is not heard');
  bus.emit('retime', { name: 'crossing', cross: 6 });
  assert.equal(u.uCrossT.value, 6, 'a cue moved the crossing');
  obj.update(6.1);
  // held 0.2 s past the crossing: the front stands there while the world's clock runs on
  bus.emit('held', { name: 'crossing', at: 6.2, elapsed: 3.52, cross: 6 });
  for (const now of [6.2, 7, 12, 40]) { obj.update(now); assert.ok(Math.abs((now - u.uCrossT.value) - 0.2) < 1e-9, `at ${now}: ${now - u.uCrossT.value} s past the crossing`); }
  // let go: the run says where its crossing now lies (in the past); the front goes on from the held moment
  bus.emit('retime', { name: 'crossing', cross: 39.8 });
  obj.update(41);
  assert.equal(u.uCrossT.value, 39.8);
  obj.update(42);
  assert.equal(u.uCrossT.value, 39.8, 'no longer held');
  obj.dispose();
  bus.emit('start', { name: 'crossing', at: 50, cross: 53 });
  assert.equal(u.uCrossT.value, 39.8, 'disposed: the bus is not heard');
});
