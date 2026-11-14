import type { motivation } from './motivation';

type Periods = Pick<ReturnType<typeof motivation>, 'daily' | 'weekly'>;
export const questReadKeys = (periods: Periods) => [
  `quests:daily:${periods.daily.starts_on}`,
  `quests:weekly:${periods.weekly.starts_on}`,
];

export function uiNotifications(
  readItems: string[],
  catalog: { id: string; category: string }[],
  periods: Periods,
) {
  const read = new Set(readItems);
  const unread_items = ['section:learn', 'section:translate'].filter((key) => !read.has(key));
  const unreadSigns = catalog.filter((sign) => !read.has(`sign:${sign.id}`));
  if (unreadSigns.length) unread_items.push('section:dictionary');
  for (const category of ['greetings', 'alphabet', 'daily']) {
    if (unreadSigns.some((sign) => sign.category === category))
      unread_items.push(`topic:${category}`);
  }
  const quest_read_items = questReadKeys(periods);
  if (quest_read_items.some((key) => !read.has(key))) unread_items.push('section:quests');
  return { unread_items, quest_read_items, expires_at: periods.daily.resets_at };
}
