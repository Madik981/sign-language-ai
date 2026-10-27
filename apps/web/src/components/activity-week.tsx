'use client';

import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { currentWeek } from '@/lib/calendar';

export function ActivityWeek({
  activeDays,
  locale,
}: {
  activeDays: string[];
  locale: 'ru' | 'kk';
}) {
  const [week, setWeek] = useState(() => currentWeek());
  useEffect(() => {
    const update = () => setWeek(currentWeek());
    const timer = window.setInterval(update, 60_000);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
    };
  }, []);
  const labels =
    locale === 'ru'
      ? ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
      : ['Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сб', 'Жс'];
  const shortDate = (date: string) => `${date.slice(8)}.${date.slice(5, 7)}`;
  return (
    <div className="activity-week">
      <div className="activity-week-caption">
        <span>{locale === 'ru' ? 'Эта неделя' : 'Осы апта'}</span>
        <span>
          {shortDate(week.days[0].date)} — {shortDate(week.days[6].date)}
        </span>
      </div>
      <div className="activity-week-days">
        {week.days.map((day, i) => {
          const done = !day.isFuture && activeDays.includes(day.date);
          return (
            <div
              key={day.date}
              className={`${done ? 'done' : ''} ${day.isFuture ? 'future' : ''}`}
              aria-current={day.isToday ? 'date' : undefined}
              aria-label={`${labels[i]}, ${day.date}${day.isToday ? (locale === 'ru' ? ', сегодня' : ', бүгін') : ''}${done ? (locale === 'ru' ? ', урок пройден' : ', сабақ аяқталды') : ''}`}
            >
              <span>{labels[i]}</span>
              <b>
                {day.number}
                {done && <Check size={12} aria-hidden="true" />}
              </b>
            </div>
          );
        })}
      </div>
    </div>
  );
}
