export type Locale = 'ru' | 'kk';
export type Track = 'rsl' | 'krsl';
export type Localized = Record<Locale, string>;
export type User = {
  id: string;
  display_name: string;
  email: string;
  ui_locale: Locale;
  output_locale: Locale;
  sign_language: Track;
  save_history: boolean;
  daily_goal: number;
};
export type Lesson = {
  id: string;
  position: number;
  title: Localized;
  description: Localized;
  duration: number;
  published: boolean;
  version: string;
  content?: Step[];
};
export type Step = { title: Localized; body: Localized; question: Localized; options: Localized[] };
export type Sign = {
  id: string;
  kind: 'word' | 'letter' | 'phrase';
  category: string;
  labels: Localized;
  description: Localized;
  status: 'draft' | 'published';
  video_url: string | null;
  sign_language: Track;
  version: string;
};
export type Progress = {
  completed: string[];
  xp: number;
  streak: number;
  active_days: string[];
  today_count: number;
  motivation: Motivation | null;
};
export type Quest = {
  id: string;
  title: Localized;
  current: number;
  target: number;
  completed: boolean;
};
export type Achievement = Quest & { description: Localized };
export type QuestPeriod = { starts_on: string; resets_at: string; tasks: Quest[] };
export type Motivation = {
  today: string;
  streak: number;
  today_count: number;
  active_days: string[];
  daily: QuestPeriod;
  weekly: QuestPeriod;
  achievements: Achievement[];
};
export type LessonChanges = { before: Motivation; after: Motivation; first_today: boolean };
export type HistoryItem = {
  id: string;
  final_text: string;
  created_at: string;
  source: string;
  output_locale: Locale;
  sign_language: Track;
};
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}`, {
      ...options,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'X-Signa-Client': 'web', ...options.headers },
    });
  } catch {
    throw new ApiError('Нет соединения с сервером. Проверьте подключение и повторите.', 0);
  }
  const body = await response.json().catch(() => ({ message: 'Сервер временно недоступен' }));
  if (!response.ok)
    throw new ApiError(
      typeof body.message === 'string' ? body.message : 'Не удалось выполнить запрос',
      response.status,
    );
  return body;
}
export const json = (body: unknown) => JSON.stringify(body);
