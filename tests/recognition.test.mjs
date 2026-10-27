import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(
  new URL('../apps/web/src/lib/recognition.ts', import.meta.url),
  'utf8',
);
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { reduceRecognition: reduce, initialRecognitionState: initial } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
);
const token = (id, text, kind = 'letter') => ({
  id,
  kind,
  text,
  modelVersion: 'test',
  dictionaryVersion: 'test',
  startMs: 0,
  endMs: 100,
});
test('repeated letters stay distinct, duplicate event delivery does not duplicate tokens', () => {
  let s = initial;
  const event = { id: 'e1', type: 'token_committed', token: token('t1', 'Н') };
  s = reduce(s, event);
  s = reduce(s, event);
  s = reduce(s, { id: 'e2', type: 'token_committed', token: token('t2', 'Н') });
  assert.equal(s.spelling.length, 2);
  s = reduce(s, { id: 'end', type: 'word_completed' });
  assert.equal(s.committed[0].text, 'НН');
  assert.equal(s.spelling.length, 0);
});
test('hypotheses, mode switches and model failures never rewrite committed content', () => {
  let s = reduce(initial, {
    id: 'e1',
    type: 'token_committed',
    token: token('t1', 'Привет', 'word'),
  });
  for (const event of [
    { id: 'e2', type: 'hypothesis', text: 'Спасибо' },
    { id: 'e3', type: 'mode_changed', mode: 'letter' },
    { id: 'e4', type: 'unavailable', reason: 'tracking_lost' },
  ])
    s = reduce(s, event);
  assert.equal(s.committed[0].text, 'Привет');
  assert.equal(s.hypothesis, null);
  assert.equal(s.mode, 'letter');
});
test('correction, deletion and undo preserve the rest of the sentence', () => {
  let s = reduce(initial, {
    id: 'e1',
    type: 'token_committed',
    token: token('t1', 'Привет', 'word'),
  });
  s = reduce(s, { id: 'e2', type: 'token_committed', token: token('t2', 'имя', 'word') });
  s = reduce(s, { id: 'e3', type: 'correction', tokenId: 't2', text: 'Анна' });
  s = reduce(s, { id: 'e4', type: 'delete', tokenId: 't1' });
  s = reduce(s, { id: 'e5', type: 'undo' });
  assert.deepEqual(
    s.committed.map((t) => t.text),
    ['Привет', 'Анна'],
  );
});
test('unfinished spelling requires a boundary and completed utterances reject new commits', () => {
  let s = reduce(initial, { id: 'e1', type: 'token_committed', token: token('t1', 'А') });
  s = reduce(s, { id: 'e2', type: 'utterance_completed' });
  assert.equal(s.completed, false);
  assert.equal(s.reason, 'finish_spelling_first');
  s = reduce(s, { id: 'e3', type: 'word_completed' });
  s = reduce(s, { id: 'e4', type: 'utterance_completed' });
  s = reduce(s, { id: 'e5', type: 'token_committed', token: token('t2', 'Б') });
  assert.equal(s.completed, true);
  assert.equal(s.spelling.length, 0);
});
