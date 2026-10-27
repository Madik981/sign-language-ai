import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../apps/web/src/lib/calendar.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { currentWeek } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
);

test('week runs Monday through Sunday and marks exactly one today', () => {
  for (const day of [26, 27, 28, 29, 30, 31]) {
    const week = currentWeek(new Date(`2026-10-${day}T10:00:00Z`));
    assert.equal(week.days[0].date, '2026-10-26');
    assert.equal(week.days[6].date, '2026-11-01');
    assert.equal(week.days.filter((d) => d.isToday).length, 1);
    assert.equal(week.days.filter((d) => d.isFuture).length, 32 - day);
  }
  const sunday = currentWeek(new Date('2026-11-01T10:00:00Z'));
  assert.equal(sunday.days[0].date, '2026-10-26');
  assert.equal(sunday.days[6].isToday, true);
});
test('Kazakhstan midnight starts a new Monday even while UTC is still Sunday', () => {
  assert.equal(currentWeek(new Date('2026-11-01T18:59:59Z')).today, '2026-11-01');
  const week = currentWeek(new Date('2026-11-01T19:00:00Z'));
  assert.equal(week.today, '2026-11-02');
  assert.equal(week.days[0].date, week.today);
});
test('weeks correctly cross year and leap-day boundaries', () => {
  assert.deepEqual(
    currentWeek(new Date('2027-01-01T10:00:00Z')).days.map((d) => d.date),
    [
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ],
  );
  assert.equal(currentWeek(new Date('2028-02-29T10:00:00Z')).days[1].date, '2028-02-29');
});
