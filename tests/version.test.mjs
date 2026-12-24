import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyFiles, formatVersion, formatVersionLabel, formatVersionStamp, nextVersion, parseVersion } from '../tools/version.mjs';

test('formatVersionStamp renders Vietnam time with abbreviated uppercase month and 2-digit year', () => {
  assert.equal(formatVersionStamp('2026-12-24T19:38:12+07:00'), '19:38 24 DEC 26');
  assert.equal(formatVersionStamp('2027-01-01T00:05:00+07:00'), '00:05 01 JAN 27');
  assert.equal(formatVersionLabel('0.0.2', '2026-12-24T19:38:12+07:00'), 'PPA0.0.2 · 19:38 24 DEC 26');
});

test('PPAx1.x2.x3 keeps x1 at 0 through Dec 31 2026 and increments x1 after Dec 31', () => {
  const beforeNewYear = Date.parse('2026-12-31T23:59:59+07:00');
  const afterNewYear = Date.parse('2027-01-01T00:00:00+07:00');

  assert.equal(formatVersion(parseVersion('PPA0.0.0')), 'PPA0.0.0');
  assert.equal(formatVersion(nextVersion('0.0.0', { ui: true, now: beforeNewYear })), 'PPA0.0.1');
  assert.equal(formatVersion(nextVersion('0.2.5', { ui: true, now: afterNewYear })), 'PPA1.0.0');
  assert.equal(formatVersion(nextVersion('1.0.0', { ui: true, now: afterNewYear })), 'PPA1.0.1');
});

test('PPAx1.x2.x3 increments x3 for single-area changes and x2 for UI + game-rule changes', () => {
  const now = Date.parse('2026-12-24T19:30:00+07:00');

  // Single area: UI only or rule only -> x3++
  assert.equal(formatVersion(nextVersion('0.0.0', { ui: true, rule: false, now })), 'PPA0.0.1');
  assert.equal(formatVersion(nextVersion('0.0.1', { ui: false, rule: true, now })), 'PPA0.0.2');

  // Both areas: UI + game rule -> x2++, x3 resets to 0
  assert.equal(formatVersion(nextVersion('0.0.2', { ui: true, rule: true, now })), 'PPA0.1.0');
  assert.equal(formatVersion(nextVersion('0.1.0', { ui: true, rule: false, now })), 'PPA0.1.1');
  assert.equal(formatVersion(nextVersion('0.1.1', { ui: true, rule: true, now })), 'PPA0.2.0');
});

test('classifyFiles separates UI files and game-rule files accurately', () => {
  assert.deepEqual(classifyFiles(['game/chat.css', 'game/chat.js']), { ui: true, rule: false });
  assert.deepEqual(classifyFiles(['js/state.js', 'js/catalog.js']), { ui: false, rule: true });
  assert.deepEqual(classifyFiles(['game/game.css', 'js/state.js']), { ui: true, rule: true });
  assert.deepEqual(classifyFiles(['game/main.js', 'game/session.js']), { ui: true, rule: true });
  assert.deepEqual(classifyFiles(['tests/version.test.mjs', 'tools/build.mjs']), { ui: false, rule: false });
});
