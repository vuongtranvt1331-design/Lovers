import test from 'node:test';
import assert from 'node:assert/strict';
import { chatMessages, messageKey, seenCutoffIndex } from '../game/chat.js';

test('seenCutoffIndex marks messages up to partner read ID as read and newer ones as sent', () => {
  const log = chatMessages([
    { id: 'm1', from: 'ppa', to: 'tbv', kind: 'text', text: 'Chào anh', at: 1000 },
    { id: 'm2', from: 'tbv', to: 'ppa', kind: 'text', text: 'Chào em', at: 2000 },
    { id: 'm3', from: 'ppa', to: 'tbv', kind: 'text', text: 'Ăn cơm chưa?', at: 3000 },
    { id: 'm4', from: 'ppa', to: 'tbv', kind: 'text', text: 'Nhớ trả lời nhé', at: 4000 },
  ]);

  assert.equal(seenCutoffIndex(log, ''), -1);
  assert.equal(seenCutoffIndex(log, 'unknown'), -1);

  const cutoff = seenCutoffIndex(log, messageKey(log[2]));
  assert.equal(cutoff, 2);
  assert.equal(0 <= cutoff, true);  // m1 read (blue VV)
  assert.equal(2 <= cutoff, true);  // m3 read (blue VV)
  assert.equal(3 <= cutoff, false); // m4 sent only (green V)
});
