type Text = { ru: string; kk: string };
export type Activity = { lesson_id: string; day: string };
export type QuestReward = {
  period: 'daily' | 'weekly';
  starts_on: string;
  reward_id: string;
  xp: number;
};
export const QUEST_XP = { daily: 10, weekly: 30, daily_all: 25, weekly_all: 75 };
const DAY = 86_400_000;
const dateAfter = (date: string, days: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);

// Only successful attempts enter this calculation. Repeats count once per lesson/day.
export function motivation(activity: Activity[], now = new Date(), rewards: QuestReward[] = []) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Qyzylorda' }).format(now);
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  const monday = dateAfter(today, -((weekday + 6) % 7));
  const valid = activity.filter((item) => item.day <= today);
  const days = [...new Set(valid.map((item) => item.day))].sort();
  const active = new Set(days);
  const todayLessons = new Set(
    valid.filter((item) => item.day === today).map((item) => item.lesson_id),
  );
  const week = valid.filter((item) => item.day >= monday);
  const weekLessons = new Set(week.map((item) => item.lesson_id));
  const weekDays = new Set(week.map((item) => item.day));
  const lessonCount = new Set(valid.map((item) => item.lesson_id)).size;
  let streak = 0;
  let cursor = active.has(today) ? today : dateAfter(today, -1);
  while (active.has(cursor)) {
    streak++;
    cursor = dateAfter(cursor, -1);
  }
  let longest = 0;
  let run = 0;
  days.forEach((day, index) => {
    run = index > 0 && dateAfter(days[index - 1], 1) === day ? run + 1 : 1;
    longest = Math.max(longest, run);
  });
  const goal = (id: string, title: Text, current: number, target: number) => ({
    id,
    title,
    current: Math.min(current, target),
    target,
    completed: current >= target,
  });
  const badge = (id: string, title: Text, description: Text, current: number, target: number) => ({
    ...goal(id, title, current, target),
    description,
  });
  const midnight = (day: string) => new Date(`${day}T00:00:00+05:00`).toISOString();
  const period = (
    kind: 'daily' | 'weekly',
    starts_on: string,
    tasks: ReturnType<typeof goal>[],
  ) => {
    const earned = (id: string) =>
      rewards.find((r) => r.period === kind && r.starts_on === starts_on && r.reward_id === id);
    const bonus = earned(`${kind}-all`);
    return {
      starts_on,
      resets_at: midnight(dateAfter(starts_on, kind === 'daily' ? 1 : 7)),
      tasks: tasks.map((task) => ({
        ...task,
        xp: earned(task.id)?.xp ?? QUEST_XP[kind],
        rewarded: !!earned(task.id),
      })),
      bonus: {
        xp: bonus?.xp ?? QUEST_XP[`${kind}_all`],
        completed: tasks.every((task) => task.completed),
        rewarded: !!bonus,
      },
    };
  };
  return {
    today,
    streak,
    today_count: todayLessons.size,
    active_days: days.slice().reverse(),
    quest_xp: rewards.reduce((sum, reward) => sum + reward.xp, 0),
    daily: period('daily', today, [
      goal(
        'daily-first',
        { ru: 'Пройдите один урок', kk: 'Бір сабақты аяқтаңыз' },
        todayLessons.size,
        1,
      ),
      goal(
        'daily-pair',
        { ru: 'Пройдите два разных урока', kk: 'Екі түрлі сабақты аяқтаңыз' },
        todayLessons.size,
        2,
      ),
    ]),
    weekly: period('weekly', monday, [
      goal(
        'weekly-lessons',
        { ru: 'Пройдите три разных урока', kk: 'Үш түрлі сабақты аяқтаңыз' },
        weekLessons.size,
        3,
      ),
      goal(
        'weekly-days',
        { ru: 'Занимайтесь в три дня недели', kk: 'Аптаның үш күнінде оқыңыз' },
        weekDays.size,
        3,
      ),
    ]),
    achievements: [
      badge(
        'first-step',
        { ru: 'Первый шаг', kk: 'Алғашқы қадам' },
        { ru: 'Пройдите один урок', kk: 'Бір сабақты аяқтаңыз' },
        lessonCount,
        1,
      ),
      badge(
        'explorer',
        { ru: 'Исследователь', kk: 'Зерттеуші' },
        { ru: 'Пройдите три разных урока', kk: 'Үш түрлі сабақты аяқтаңыз' },
        lessonCount,
        3,
      ),
      badge(
        'rhythm',
        { ru: 'В ритме', kk: 'Ырғақта' },
        { ru: 'Занимайтесь три дня подряд', kk: 'Үш күн қатарынан оқыңыз' },
        longest,
        3,
      ),
      badge(
        'dedication',
        { ru: 'Постоянство', kk: 'Тұрақтылық' },
        { ru: 'Занимайтесь в семь разных дней', kk: 'Жеті түрлі күнде оқыңыз' },
        days.length,
        7,
      ),
    ],
  };
}

export function pendingQuestRewards(state: ReturnType<typeof motivation>): QuestReward[] {
  const rewards: QuestReward[] = [];
  for (const kind of ['daily', 'weekly'] as const) {
    const period = state[kind];
    for (const task of period.tasks) {
      if (task.completed && !task.rewarded)
        rewards.push({
          period: kind,
          starts_on: period.starts_on,
          reward_id: task.id,
          xp: task.xp,
        });
    }
    if (period.bonus.completed && !period.bonus.rewarded)
      rewards.push({
        period: kind,
        starts_on: period.starts_on,
        reward_id: `${kind}-all`,
        xp: period.bonus.xp,
      });
  }
  return rewards;
}
