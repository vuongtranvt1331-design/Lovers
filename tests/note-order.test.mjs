import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate as tick } from 'node:timers/promises';
import { createNoteOrder } from '../js/notes.js';
import { PocketDB } from '../js/db.js';

const day = '2026-12-27';
const rows = (ids, updatedAt, owner = 'ppa', date = day) => ({
  owner, date, updatedAt, tasks: [...ids].map(id => ({ id, text: id, done: false })),
});
const ids = book => book.view().tasks.map(t => t.id).join('');

function fixture(t) {
  const requests = [];
  t.mock.method(PocketDB.notes, 'move', (owner, date, id, before, options) => {
    assert.equal(options.returnView, true);
    return new Promise((resolve, reject) => requests.push({ owner, date, id, before, resolve, reject }));
  });
  const failures = [];
  const open = (owner = 'ppa', date = day) => {
    const book = createNoteOrder(owner, date, (source, failed) => {
      if (failed) failures.push(source);
    });
    book.receive(rows('abcd', 1, owner, date));
    return book;
  };
  return { open, requests, failures };
}

test('repeated moves are instant, saved in order, and never undone by delayed echoes', async t => {
  const { open, requests } = fixture(t);
  const book = open();
  const original = book.view();
  assert(book.move('a', null));
  assert.equal(ids(book), 'bcda');
  assert(book.move('d', 'b'));
  assert.equal(ids(book), 'dbca');
  assert.equal(requests.length, 1);
  assert.deepEqual(original, rows('abcd', 1));
  book.receive(original);
  assert.equal(ids(book), 'dbca');
  requests[0].resolve(rows('bcda', 1));
  await tick();
  assert.equal(requests[1].id, 'd');
  assert.equal(requests[1].before, 'b');
  requests[1].resolve(rows('dbca', 2));
  await tick();
  assert(!book.saving);
  book.receive(rows('bcda', 2));
  assert.equal(ids(book), 'dbca');
  book.receive(rows('dbca', 3));
  book.receive(rows('abcd', 1));
  assert.equal(ids(book), 'dbca');
});

test('server updates during a move preserve edits and deletions, including an early acknowledgement', async t => {
  const { open, requests } = fixture(t);
  const book = open();
  book.move('d', 'a');
  const changed = rows('abde', 2);
  changed.tasks[0].done = true;
  book.receive(changed);
  assert.equal(ids(book), 'dabe');
  assert.equal(book.view().tasks[1].done, true);
  book.receive(rows('dabe', 3));
  book.receive(rows('dabef', 4));
  requests[0].resolve(rows('dabe', 2));
  await tick();
  assert.equal(ids(book), 'dabef');
  book.receive(rows('afdeb', 5));
  assert.equal(ids(book), 'afdeb');
});

test('failure rolls back only its move, preserving newer remote rows and subsequent moves', async t => {
  const { open, requests, failures } = fixture(t);
  const book = open();
  book.move('d', 'a');
  book.move('c', 'a');
  assert.equal(ids(book), 'dcab');
  book.receive(rows('abcde', 2));
  requests[0].reject(new Error('offline'));
  await tick();
  assert.equal(ids(book), 'cabde');
  assert.deepEqual(failures, [book]);
  requests[1].resolve(rows('cabde', 2));
  await tick();
  assert(!book.saving);
  assert.equal(ids(book), 'cabde');
});

test('other profile and next day use independent queues; no-op and deleted targets never create rows', async t => {
  const { open, requests } = fixture(t);
  const a = open(), b = open('tbv'), tomorrow = open('ppa', '2026-12-28');
  for (const pair of [['a','a'], ['a','b'], ['z','a'], ['a','z'], ['d',null]]) assert(!a.move(...pair));
  assert.equal(requests.length, 0);
  a.move('a', 'd');
  b.move('c', 'a');
  tomorrow.move('b', 'a');
  assert.deepEqual(requests.map(r => [r.owner, r.date]), [['ppa',day], ['tbv',day], ['ppa','2026-12-28']]);
  a.receive(rows('abc', 2));
  b.receive(rows('abc', 2)); // Wrong owner.
  tomorrow.receive(rows('abc', 2)); // Wrong date.
  requests[0].resolve(false);
  requests[1].resolve(rows('cabd', 1, 'tbv'));
  requests[2].resolve(rows('bacd', 1, 'ppa', '2026-12-28'));
  await tick();
  assert.deepEqual([a, b, tomorrow].map(ids), ['abc', 'cabd', 'bacd']);
});
