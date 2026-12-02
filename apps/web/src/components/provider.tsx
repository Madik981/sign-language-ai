'use client';
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  type ReactNode,
} from 'react';
import {
  api,
  ApiError,
  type User,
  type Locale,
  type Track,
  type Lesson,
  type Progress,
  type UiNotifications,
  json,
} from '@/lib/api';
const emptyProgress: Progress = {
  completed: [],
  xp: 0,
  streak: 0,
  active_days: [],
  today_count: 0,
  motivation: null,
};
export type TranslationDraft = { text: string; source: 'manual' | 'recognition' };
const emptyDraft: TranslationDraft = { text: '', source: 'manual' };
type ContextValue = {
  user: User | null;
  locale: Locale;
  outputLocale: Locale;
  track: Track;
  t: (ru: string, kk: string) => string;
  lessons: Lesson[];
  progress: Progress;
  loading: boolean;
  offline: boolean;
  refresh: () => Promise<void>;
  setUser: (user: User | null) => void;
  setLocale: (v: Locale) => void;
  setOutputLocale: (v: Locale) => void;
  setTrack: (v: Track) => void;
  authOpen: boolean;
  openAuth: () => void;
  openRegistration: () => void;
  authMode: 'login' | 'register';
  closeAuth: () => void;
  notify: (message: string) => void;
  savePreferences: (values: Partial<User>) => Promise<void>;
  isUnread: (item: string) => boolean;
  markRead: (...items: string[]) => void;
  draft: string;
  draftSource: TranslationDraft['source'];
  setDraft: (v: string, source?: TranslationDraft['source']) => void;
  clearPrivateState: () => void;
};
const Context = createContext<ContextValue | null>(null);
export function Provider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null),
    [locale, setLocaleState] = useState<Locale>('ru'),
    [outputLocale, setOutputLocale] = useState<Locale>('ru'),
    [track, setTrack] = useState<Track>('rsl');
  const [lessons, setLessons] = useState<Lesson[]>([]),
    [progress, setProgress] = useState(emptyProgress),
    [loading, setLoading] = useState(true),
    [offline, setOffline] = useState(false),
    [authOpen, setAuthOpen] = useState(false),
    [authMode, setAuthMode] = useState<'login' | 'register'>('login'),
    [toast, setToast] = useState('');
  const [drafts, setDrafts] = useState<Partial<Record<Locale, TranslationDraft>>>({});
  const { text: draft, source: draftSource } = drafts[outputLocale] ?? emptyDraft;
  const setDraft = useCallback(
    (text: string, source: TranslationDraft['source'] = 'manual') => {
      setDrafts((current) => ({ ...current, [outputLocale]: { text, source } }));
    },
    [outputLocale],
  );
  const notify = useCallback((message: string) => setToast(message), []);
  const refreshVersion = useRef(0);
  const pendingReads = useRef(new Set<string>());
  const refresh = useCallback(async () => {
    const version = ++refreshVersion.current;
    try {
      const me = await api<User>('auth/me');
      if (version !== refreshVersion.current) return;
      setUser(me);
      setLocaleState(me.ui_locale);
      setOutputLocale(me.output_locale);
      setTrack(me.sign_language);
      if (me.role === 'admin') {
        setLessons([]);
        setProgress(emptyProgress);
        setOffline(false);
        return;
      }
      const [courses, nextProgress] = await Promise.all([
        api<{ lessons: Lesson[] }>('courses'),
        api<Progress>('progress'),
      ]);
      if (version !== refreshVersion.current) return;
      setLessons(courses.lessons);
      setProgress(nextProgress);
      setOffline(false);
    } catch (error) {
      if (version !== refreshVersion.current) return;
      if (error instanceof ApiError && error.status === 401) {
        setUser(null);
        setProgress(emptyProgress);
        setLessons([]);
        setOffline(false);
      } else setOffline(true);
    } finally {
      if (version === refreshVersion.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    const saved = localStorage.getItem('signa-locale');
    if (saved === 'kk' || saved === 'ru') setLocaleState(saved);
    void refresh();
    window.addEventListener('qolym:session-changed', refresh);
    return () => window.removeEventListener('qolym:session-changed', refresh);
  }, [refresh]);
  useEffect(() => {
    document.documentElement.lang = locale === 'kk' ? 'kk' : 'ru';
  }, [locale]);
  useEffect(() => {
    const reset = user?.notifications.expires_at;
    if (!user || !reset) return;
    const deadline = Date.parse(reset);
    const timer = window.setTimeout(
      () => void refresh(),
      Math.max(1000, deadline - Date.now() + 100),
    );
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user?.id, user?.notifications.expires_at, refresh]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(''), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  async function savePreferences(values: Partial<User>) {
    const me = await api<User>('preferences', { method: 'PATCH', body: json(values) });
    setUser(me);
    setLocaleState(me.ui_locale);
    setOutputLocale(me.output_locale);
    setTrack(me.sign_language);
  }
  function markRead(...items: string[]) {
    if (!user) return;
    const userId = user.id;
    const targets = items.flatMap((item) =>
      item === 'section:dictionary' || item.startsWith('topic:')
        ? []
        : item === 'section:quests'
          ? user.notifications.quest_read_items
          : [item],
    );
    const unread = [...new Set(targets)].filter(
      (item) => !user.read_items.includes(item) && !pendingReads.current.has(`${userId}:${item}`),
    );
    if (!unread.length) return;
    unread.forEach((item) => pendingReads.current.add(`${userId}:${item}`));
    const merge = (readItems: string[]) =>
      setUser((current) =>
        current?.id === userId
          ? { ...current, read_items: [...new Set([...current.read_items, ...readItems])] }
          : current,
      );
    merge(unread);
    const dismissed = user.notifications.unread_items.filter(
      (item) => targets.includes(item) || (item === 'section:quests' && items.includes(item)),
    );
    setUser((current) =>
      current?.id === userId
        ? {
            ...current,
            notifications: {
              ...current.notifications,
              unread_items: current.notifications.unread_items.filter(
                (item) => !dismissed.includes(item),
              ),
            },
          }
        : current,
    );
    void api<{ read_items: string[]; notifications: UiNotifications }>('ui/read-items', {
      method: 'POST',
      body: json({ items: unread }),
      keepalive: true,
    })
      .then((result) => {
        merge(result.read_items);
        setUser((current) =>
          current?.id === userId &&
          current.sign_language === user.sign_language &&
          Date.parse(result.notifications.expires_at) >=
            Date.parse(current.notifications.expires_at)
            ? { ...current, notifications: result.notifications }
            : current,
        );
      })
      .catch((error) => {
        setUser((current) =>
          current?.id === userId
            ? {
                ...current,
                read_items: current.read_items.filter((item) => !unread.includes(item)),
                notifications: {
                  ...current.notifications,
                  unread_items: [...new Set([...current.notifications.unread_items, ...dismissed])],
                },
              }
            : current,
        );
        if (error instanceof ApiError && error.status === 409) void refresh();
        notify(
          locale === 'ru'
            ? 'Не удалось сохранить просмотр. Попробуйте ещё раз.'
            : 'Қаралғанын сақтау мүмкін болмады. Қайталап көріңіз.',
        );
      })
      .finally(() => unread.forEach((item) => pendingReads.current.delete(`${userId}:${item}`)));
  }
  function setLocale(value: Locale) {
    setLocaleState(value);
    localStorage.setItem('signa-locale', value);
    if (user) void savePreferences({ ui_locale: value }).catch((e) => notify(e.message));
  }
  const clearPrivateState = () => {
    refreshVersion.current++;
    setLoading(false);
    setUser(null);
    setProgress(emptyProgress);
    setLessons([]);
    setDrafts({});
  };
  return (
    <Context.Provider
      value={{
        user,
        locale,
        outputLocale,
        track,
        t: (ru, kk) => (locale === 'ru' ? ru : kk),
        lessons,
        progress,
        loading,
        offline,
        refresh,
        setUser,
        setLocale,
        setOutputLocale,
        setTrack,
        authOpen,
        authMode,
        openAuth: () => {
          setAuthMode('login');
          setAuthOpen(true);
        },
        openRegistration: () => {
          setAuthMode('register');
          setAuthOpen(true);
        },
        closeAuth: () => setAuthOpen(false),
        notify,
        savePreferences,
        isUnread: (item) =>
          !!user &&
          (item.startsWith('section:') || item.startsWith('topic:')
            ? user.notifications.unread_items.includes(item)
            : !user.read_items.includes(item)),
        markRead,
        draft,
        draftSource,
        setDraft,
        clearPrivateState,
      }}
    >
      {children}
      {toast && (
        <div className="toast" role="status">
          {toast}
          <button onClick={() => setToast('')} aria-label={locale === 'ru' ? 'Закрыть' : 'Жабу'}>
            ×
          </button>
        </div>
      )}
    </Context.Provider>
  );
}
export function useApp() {
  const value = useContext(Context);
  if (!value) throw new Error('Missing Provider');
  return value;
}
