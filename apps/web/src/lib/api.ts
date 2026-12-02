export type Locale = 'ru' | 'kk';
export type Track = 'rsl' | 'krsl';
export type Localized = Record<Locale, string>;
export type UiNotifications = {
  unread_items: string[];
  quest_read_items: string[];
  expires_at: string;
};
export type User = {
  id: string;
  role: 'learner' | 'editor' | 'reviewer' | 'admin';
  display_name: string;
  email: string;
  ui_locale: Locale;
  output_locale: Locale;
  sign_language: Track;
  save_history: boolean;
  daily_goal: number;
  read_items: string[];
  notifications: UiNotifications;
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
  practice?: LessonPractice;
};
export type Step = { title: Localized; body: Localized; question: Localized; options: Localized[] };
export type LessonPractice = {
  kind: 'gesture';
  sign_language: 'rsl';
  steps: { letter: string; hint: Localized }[];
  familiar: boolean | null;
  camera_consent: boolean;
  gesture_auto_retry: boolean | null;
};
export type LessonResult = {
  score: number;
  total: number;
  passed: boolean;
  xp: number;
  saved: boolean;
  changes?: LessonChanges;
};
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
export type SignDraft = Sign & { revision: number; review_note: string | null };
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
export type RewardQuest = Quest & { xp: number; rewarded: boolean };
export type QuestBonus = { xp: number; completed: boolean; rewarded: boolean };
export type QuestPeriod = {
  starts_on: string;
  resets_at: string;
  tasks: RewardQuest[];
  bonus: QuestBonus;
};
export type Motivation = {
  today: string;
  streak: number;
  today_count: number;
  active_days: string[];
  quest_xp: number;
  daily: QuestPeriod;
  weekly: QuestPeriod;
  achievements: Achievement[];
};
export type QuestReward = {
  period: 'daily' | 'weekly';
  starts_on: string;
  reward_id: string;
  xp: number;
};
export type LessonChanges = {
  before: Motivation;
  after: Motivation;
  first_today: boolean;
  rewards: QuestReward[];
};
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
  if (response.status === 403 && body?.code === 'admin_only_session') {
    window.dispatchEvent(new Event('qolym:session-changed'));
  }
  if (!response.ok)
    throw new ApiError(
      typeof body.message === 'string' ? body.message : 'Не удалось выполнить запрос',
      response.status,
    );
  return body;
}
export const json = (body: unknown) => JSON.stringify(body);
