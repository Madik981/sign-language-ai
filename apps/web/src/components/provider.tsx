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
    [authMode, setAuthMode] = useState<'login' | 'register'>('login'),
    [toast, setToast] = useState(''),
    [draft, setDraft] = useState('');
  const notify = useCallback((message: string) => setToast(message), []);
  const refreshVersion = useRef(0);
  const refresh = useCallback(async () => {
    const version = ++refreshVersion.current;
    try {
      const me = await api<User>('auth/me');
      if (version !== refreshVersion.current) return;
      setUser(me);
      setLocaleState(me.ui_locale);
      setOutputLocale(me.output_locale);
      setTrack(me.sign_language);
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
  }, [refresh]);
  useEffect(() => {
    document.documentElement.lang = locale === 'kk' ? 'kk' : 'ru';
  }, [locale]);
  useEffect(() => {
    const reset = progress.motivation?.daily.resets_at;
    if (!user || !reset) return;
    const deadline = Date.parse(reset);
    const timer = window.setTimeout(
      () => void refresh(),
      Math.max(1000, deadline - Date.now() + 100),
    );
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() >= deadline) void refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user?.id, progress.motivation?.daily.resets_at, refresh]);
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
    refreshVersion.current++;
    setLoading(false);
    setUser(null);
    setProgress(emptyProgress);
    setLessons([]);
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
