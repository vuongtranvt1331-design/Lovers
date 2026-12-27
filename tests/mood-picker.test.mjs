import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bindMoodPicker } from '../game/moodPicker.js';
import { FocusState } from '../js/state.js';

const tick = () => new Promise(resolve => setImmediate(resolve));

function picker(t) {
  const button = () => ({
    dataset: {},
    setAttribute(name, value) { this[name] = value; },
  });
  const buttons = [];
  const bar = { ...button(), append(node) { buttons.push(node); } };
  const dialog = { open: true, dataset: { owner: 'ppa' }, querySelector: () => bar };
  const oldDocument = globalThis.document;
  globalThis.document = { createElement: button };
  FocusState.clearRemote();
  t.after(() => {
    FocusState.clearRemote();
    if (oldDocument === undefined) delete globalThis.document;
    else globalThis.document = oldDocument;
  });
  let revision = 0;
  function publish(mood, moodVersion) {
    FocusState.applyRemote({ revision: ++revision, messages: [], plant: null,
      users: { ppa: { mood, moodVersion }, tbv: { mood: 'sleepy', moodVersion: 1 } } });
  }
  publish('happy', 1);
  const writes = [];
  const notices = [];
  let online = true;
  let sounds = 0;
  t.mock.method(FocusState, 'setMood', (owner, value) => new Promise((resolve, reject) => {
    writes.push({ owner, value, resolve, reject });
  }));
  const refresh = bindMoodPicker(dialog, () => 'ppa', () => online,
    text => notices.push(text), () => sounds++);
  refresh();
  return {
    dialog, refresh, publish, writes, notices,
    connect(value) { online = value; refresh(); },
    tap(id) { buttons.find(b => b.dataset.mood === id).onclick(); },
    sounds: () => sounds,
    check(id, mine = true) {
      assert.ok(buttons.every(b => b.disabled === !mine));
      const pressed = buttons.filter(b => b['aria-pressed'] === 'true');
      assert.deepEqual(pressed.map(b => b.dataset.mood), id ? [id] : []);
      assert.equal(bar.dataset.selected, String(Boolean(id)));
    },
  };
}

test('taps update immediately, survive snapshots and coalesce while saving, including clear', async t => {
  const ui = picker(t);
  ui.tap('sad');
  ui.check('sad');
  assert.equal(ui.sounds(), 1);
  assert.equal(FocusState.data.users.ppa.mood, 'happy');
  ui.tap('angry');
  ui.check('angry');
  ui.tap('angry');
  ui.check('');
  assert.equal(ui.writes.length, 1);
  ui.publish('sad', 2);
  ui.refresh();
  ui.check('');
  ui.writes[0].resolve(true);
  await tick();
  ui.check('');
  assert.deepEqual(ui.writes.map(w => [w.owner, w.value]), [['ppa', 'sad'], ['ppa', '']]);
  ui.publish('', 3);
  ui.writes[1].resolve(true);
  await tick();
  ui.check('');
  assert.equal(ui.sounds(), 3);
  assert.deepEqual(ui.notices, []);
});

test('an older failure does not discard a newer tap, a final failure restores confirmed mood', async t => {
  const ui = picker(t);
  ui.tap('angry');
  ui.tap('stressed');
  ui.writes[0].reject(new Error('timeout'));
  await tick();
  ui.check('stressed');
  assert.equal(ui.writes[1].value, 'stressed');
  assert.deepEqual(ui.notices, []);
  ui.writes[1].reject(new Error('failed'));
  await tick();
  ui.check('happy');
  assert.match(ui.notices.at(-1), /Chưa lưu/);
  ui.tap('sad');
  ui.check('sad');
  assert.equal(ui.notices.at(-1), '');
  ui.publish('sad', 2);
  ui.writes[2].resolve(true);
  await tick();
});

test('switching notebooks keeps partner read-only and a conflicting edit wins', async t => {
  const ui = picker(t);
  ui.tap('angry');
  ui.dialog.dataset.owner = 'tbv';
  ui.refresh();
  ui.check('sleepy', false);
  ui.tap('sad');
  ui.check('sleepy', false);
  ui.dialog.dataset.owner = 'ppa';
  ui.refresh();
  ui.check('angry');
  ui.publish('stressed', 2);
  ui.writes[0].resolve(false);
  await tick();
  ui.check('stressed');
  assert.equal(ui.writes.length, 1);
  assert.match(ui.notices.at(-1), /máy khác/);
});

test('reconnect flushes just the latest offline choice even after closing Notes', async t => {
  const ui = picker(t);
  ui.connect(false);
  ui.tap('angry');
  ui.tap('sad');
  ui.check('sad');
  assert.equal(ui.writes.length, 0);
  ui.dialog.open = false;
  ui.connect(true);
  assert.deepEqual(ui.writes.map(w => w.value), ['sad']);
  ui.publish('sad', 2);
  ui.writes[0].resolve(true);
  await tick();
  ui.dialog.open = true;
  ui.refresh();
  ui.check('sad');
});

test('a queued tap cannot overwrite another device on reconnect', t => {
  const ui = picker(t);
  ui.connect(false);
  ui.tap('angry');
  ui.publish('sad', 2);
  ui.connect(true);
  ui.check('sad');
  assert.equal(ui.writes.length, 0);
  assert.match(ui.notices.at(-1), /máy khác/);
});
