'use client';
import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import {
  api,
  ApiError,
  type User,
  type Locale,
  type Track,
  type Lesson,
  type Progress,
  json,
} from '@/lib/api';
const emptyProgress: Progress = {
  completed: [],
  xp: 0,
  streak: 0,
  active_days: [],
  today_count: 0,
};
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
  closeAuth: () => void;
  notify: (message: string) => void;
  savePreferences: (values: Partial<User>) => Promise<void>;
  draft: string;
  setDraft: (v: string) => void;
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
    [toast, setToast] = useState(''),
    [draft, setDraft] = useState('');
  const notify = useCallback((message: string) => setToast(message), []);
  const refresh = useCallback(async () => {
    try {
      const [courseResult, meResult] = await Promise.allSettled([
        api<{ lessons: Lesson[] }>('courses'),
        api<User>('auth/me'),
      ]);
      if (courseResult.status === 'fulfilled') {
        setLessons(courseResult.value.lessons);
        setOffline(false);
      } else setOffline(true);
      if (meResult.status === 'fulfilled') {
        const me = meResult.value;
        setUser(me);
        setLocaleState(me.ui_locale);
        setOutputLocale(me.output_locale);
        setTrack(me.sign_language);
        setProgress(await api<Progress>('progress'));
      } else if (meResult.reason instanceof ApiError && meResult.reason.status === 401) {
        setUser(null);
        setProgress(emptyProgress);
      } else setOffline(true);
    } catch {
      setOffline(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const saved = localStorage.getItem('signa-locale');
    if (saved === 'kk' || saved === 'ru') setLocaleState(saved);
    void refresh();
  }, [refresh]);
  useEffect(() => {
    document.documentElement.lang = locale === 'kk' ? 'kk' : 'ru';
  }, [locale]);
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
  function setLocale(value: Locale) {
    setLocaleState(value);
    localStorage.setItem('signa-locale', value);
    if (user) void savePreferences({ ui_locale: value }).catch((e) => notify(e.message));
  }
  const clearPrivateState = () => {
    setUser(null);
    setProgress(emptyProgress);
    setDraft('');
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
        openAuth: () => setAuthOpen(true),
        closeAuth: () => setAuthOpen(false),
        notify,
        savePreferences,
        draft,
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
