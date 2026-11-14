import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
const source = await readFile(new URL('../apps/api/src/motivation.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { motivation, pendingQuestRewards, QUEST_XP } = await import(
  `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`
);
const row = (lesson_id, day) => ({ lesson_id, day });
const uiSource = await readFile(
  new URL('../apps/api/src/ui-notifications.ts', import.meta.url),
  'utf8',
);
const uiCompiled = ts.transpileModule(uiSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { uiNotifications, questReadKeys } = await import(
  `data:text/javascript;base64,${Buffer.from(uiCompiled).toString('base64')}`
);

test('dictionary and topic indicators remain until every card is read, including new cards', () => {
  const catalog = [
    { id: 'hello', category: 'greetings' },
    { id: 'bye', category: 'greetings' },
    { id: 'water', category: 'daily' },
  ];
  const periods = motivation([], new Date('2026-11-14T10:00:00Z'));
  const opened = ['section:dictionary', 'topic:greetings'];
  const state = (read, cards = catalog) => uiNotifications(read, cards, periods).unread_items;
  assert.ok(state(opened).includes('section:dictionary'));
  assert.ok(state([...opened, 'sign:hello']).includes('topic:greetings'));
  const greetingsRead = [...opened, 'sign:hello', 'sign:bye'];
  assert.ok(!state(greetingsRead).includes('topic:greetings'));
  assert.ok(state(greetingsRead).includes('section:dictionary'));
  const allRead = [...greetingsRead, 'sign:water'];
  assert.ok(!state(allRead).includes('section:dictionary'));
  assert.ok(
    state(allRead, [...catalog, { id: 'thanks', category: 'greetings' }]).includes(
      'section:dictionary',
    ),
  );
  assert.ok(!state([], []).includes('section:dictionary'));
});

test('quest notifications return at Kazakhstan midnight and Monday regardless of legacy section reads', () => {
  const beforeMidnight = motivation([], new Date('2026-11-15T18:59:59Z'));
  const dailyReset = motivation([], new Date('2026-11-14T19:00:00Z'));
  const previousDay = motivation([], new Date('2026-11-14T18:59:59Z'));
  const monday = motivation([], new Date('2026-11-15T19:00:00Z'));
  const read = ['section:quests', ...questReadKeys(beforeMidnight)];
  assert.ok(!uiNotifications(read, [], beforeMidnight).unread_items.includes('section:quests'));
  assert.ok(
    uiNotifications(['section:quests'], [], beforeMidnight).unread_items.includes('section:quests'),
  );
  assert.ok(
    uiNotifications(questReadKeys(previousDay), [], dailyReset).unread_items.includes(
      'section:quests',
    ),
  );
  assert.equal(questReadKeys(previousDay)[1], questReadKeys(dailyReset)[1]);
  assert.notEqual(questReadKeys(beforeMidnight)[1], questReadKeys(monday)[1]);
  assert.ok(uiNotifications(read, [], monday).unread_items.includes('section:quests'));
  assert.ok(
    uiNotifications(
      [read[0], questReadKeys(monday)[0], ...read.slice(1)],
      [],
      monday,
    ).unread_items.includes('section:quests'),
  );
  assert.ok(
    !uiNotifications([...read, ...questReadKeys(monday)], [], monday).unread_items.includes(
      'section:quests',
    ),
  );
  assert.equal(uiNotifications(read, [], beforeMidnight).expires_at, '2026-11-15T19:00:00.000Z');
});

test('tasks count distinct lessons and days, repeats cannot inflate them', () => {
  const state = motivation(
    [
      row('a', '2026-10-28'),
      row('a', '2026-10-28'),
      row('b', '2026-10-28'),
      row('a', '2026-10-27'),
      row('a', '2026-10-26'),
      row('c', '2026-10-26'),
    ],
    new Date('2026-10-28T10:00:00Z'),
  );
  assert.deepEqual(
    state.daily.tasks.map((t) => t.current),
    [1, 2],
  );
  assert.deepEqual(
    state.weekly.tasks.map((t) => t.current),
    [3, 3],
  );
  assert.equal(state.streak, 3);
  assert.equal(state.achievements.filter((a) => a.completed).length, 3);
});

test('Kazakhstan midnight resets daily tasks and Monday resets weekly tasks', () => {
  const activity = [row('a', '2026-11-01'), row('b', '2026-10-31')];
  const sunday = motivation(activity, new Date('2026-11-01T18:59:59Z'));
  assert.equal(sunday.daily.tasks[0].completed, true);
  assert.equal(sunday.weekly.tasks[0].current, 2);
  assert.equal(sunday.daily.resets_at, '2026-11-01T19:00:00.000Z');
  assert.equal(sunday.weekly.resets_at, sunday.daily.resets_at);
  const monday = motivation(activity, new Date('2026-11-01T19:00:00Z'));
  assert.equal(monday.today, '2026-11-02');
  assert.equal(monday.weekly.starts_on, '2026-11-02');
  assert.ok([...monday.daily.tasks, ...monday.weekly.tasks].every((t) => t.current === 0));
  assert.equal(monday.streak, 2);
});

test('earned badges survive broken streaks and period changes', () => {
  const activity = Array.from({ length: 7 }, (_, i) => row(`lesson-${i % 3}`, `2026-10-${20 + i}`));
  const state = motivation(activity, new Date('2027-01-01T10:00:00Z'));
  assert.equal(state.streak, 0);
  assert.ok(state.achievements.every((a) => a.completed));
  assert.ok(state.daily.tasks.every((t) => t.current === 0));
  assert.equal(state.weekly.starts_on, '2026-12-28');
});

test('empty accounts have no earned badges or task progress', () => {
  const state = motivation([], new Date('2026-10-29T10:00:00Z'));
  assert.equal(state.today_count, 0);
  assert.equal(state.streak, 0);
  assert.ok(state.achievements.every((a) => !a.completed && a.current === 0));
});

test('daily and weekly rewards include larger full-set bonuses and are claimed once', () => {
  const now = new Date('2026-10-28T10:00:00Z');
  const activity = [
    row('a', '2026-10-26'),
    row('b', '2026-10-27'),
    row('c', '2026-10-28'),
    row('a', '2026-10-28'),
  ];
  const state = motivation(activity, now);
  assert.ok(QUEST_XP.daily < QUEST_XP.weekly);
  assert.ok(state.daily.bonus.xp > state.daily.tasks[0].xp);
  assert.ok(state.weekly.bonus.xp > state.weekly.tasks[0].xp);
  const rewards = pendingQuestRewards(state);
  assert.equal(rewards.length, 6);
  assert.equal(
    rewards.filter((r) => r.period === 'daily').reduce((sum, r) => sum + r.xp, 0),
    45,
  );
  assert.equal(
    rewards.filter((r) => r.period === 'weekly').reduce((sum, r) => sum + r.xp, 0),
    135,
  );
  const claimed = motivation(activity, now, rewards);
  assert.equal(claimed.quest_xp, 180);
  assert.ok(claimed.daily.bonus.rewarded && claimed.weekly.bonus.rewarded);
  assert.deepEqual(pendingQuestRewards(claimed), []);
});

test('old reward XP survives day/week reset while new periods can earn again', () => {
  const activity = [
    row('a', '2026-10-30'),
    row('b', '2026-10-31'),
    row('c', '2026-11-01'),
    row('a', '2026-11-01'),
  ];
  const rewards = pendingQuestRewards(motivation(activity, new Date('2026-11-01T18:59:59Z')));
  const emptyMonday = motivation(activity, new Date('2026-11-01T19:00:00Z'), rewards);
  assert.equal(emptyMonday.quest_xp, 180);
  assert.equal(emptyMonday.daily.bonus.rewarded, false);
  assert.equal(emptyMonday.weekly.bonus.rewarded, false);
  assert.deepEqual(pendingQuestRewards(emptyMonday), []);
  const monday = motivation(
    [...activity, row('a', '2026-11-02')],
    new Date('2026-11-01T19:00:00Z'),
    rewards,
  );
  assert.deepEqual(pendingQuestRewards(monday), [
    { period: 'daily', starts_on: '2026-11-02', reward_id: 'daily-first', xp: 10 },
  ]);
});
