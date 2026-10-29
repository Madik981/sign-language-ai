type Text = { ru: string; kk: string };
export type Activity = { lesson_id: string; day: string };
const DAY = 86_400_000;
const dateAfter = (date: string, days: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);

// Only successful attempts enter this calculation. Repeats count once per lesson/day.
export function motivation(activity: Activity[], now = new Date()) {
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
  return {
    today,
    streak,
    today_count: todayLessons.size,
    active_days: days.slice().reverse(),
    daily: {
      starts_on: today,
      resets_at: midnight(dateAfter(today, 1)),
      tasks: [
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
      ],
    },
    weekly: {
      starts_on: monday,
      resets_at: midnight(dateAfter(monday, 7)),
      tasks: [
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
      ],
    },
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
