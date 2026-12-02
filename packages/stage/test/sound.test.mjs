// The effects' context follows the output (stage/sound.js), after Licėjus, 2 Dec 2026.
import test from 'node:test';
import assert from 'node:assert/strict';
import { followOutput } from '../stage/sound.js';

const fakeContext = ({ sink }) => {
  const c = { state: 'suspended', sinks: [], resumes: 0, resume() { c.resumes++; c.state = 'running'; return Promise.resolve(); } };
  if (sink) c.setSinkId = (id) => { c.sinks.push(id); return Promise.resolve(); };
  return c;
};

test('device change: setSinkId where it exists, else a new context', () => {
  const md = new EventTarget(), a = fakeContext({ sink: true }), b = fakeContext({ sink: false }), made = [];
  followOutput({ mediaDevices: md, contexts: () => [a, b], recreate: (c) => made.push(c) });
  md.dispatchEvent(new Event('devicechange'));
  assert.deepEqual(a.sinks, ['']); assert.deepEqual(made, [b]);
  assert.equal(a.resumes, 1);                           // and every context resumed
});

test('stopped, a device change does nothing; closed contexts are left alone', () => {
  const md = new EventTarget(), a = fakeContext({ sink: true }), z = fakeContext({ sink: true }); z.state = 'closed';
  const stop = followOutput({ mediaDevices: md, contexts: () => [a, z], recreate() {} });
  md.dispatchEvent(new Event('devicechange')); assert.deepEqual(z.sinks, []);
  stop(); md.dispatchEvent(new Event('devicechange')); assert.deepEqual(a.sinks, ['']);
});

test('no mediaDevices: nothing to follow, no throw', () => {
  assert.doesNotThrow(() => followOutput({ mediaDevices: undefined, contexts: () => [], recreate() {} })());
});
