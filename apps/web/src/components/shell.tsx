'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  LogOut,
  ScanLine,
  BookOpen,
  GraduationCap,
  UserRound,
  Hand,
  ArrowUpRight,
  ChevronDown,
  Globe2,
  ArrowRight,
  ShieldCheck,
  Flame,
  Settings2,
} from 'lucide-react';
import { useApp } from './provider';
import { Modal, ErrorBox } from './ui';
import { api, json, type User } from '@/lib/api';
export function Shell({ children }: { children: ReactNode }) {
  const { t, user, locale, setLocale, openAuth, authOpen, closeAuth, offline, refresh, progress } =
    useApp();
  const pathname = usePathname();
  const isWelcome = pathname === '/welcome';
  const nav = [
    { href: '/learn', label: t('Обучение', 'Оқу'), icon: GraduationCap },
    { href: '/translate', label: t('Переводчик', 'Аудармашы'), icon: ScanLine },
    { href: '/dictionary', label: t('Словарь', 'Сөздік'), icon: BookOpen },
  ];
  const isActive = (href: string) =>
    pathname === href ||
    pathname.startsWith(`${href}/`) ||
    (href === '/translate' && pathname === '/history');
  return (
    <>
      <a href="#main" className="skip-link">
        {t('К содержимому', 'Мазмұнға өту')}
      </a>
      {!isWelcome && (
        <aside className="sidebar">
          <Link
            href="/welcome"
            className="brand"
            aria-label={t('Qolym — приветственная страница', 'Qolym — қош келдіңіз')}
          >
            <span className="brand-icon">
              <Hand size={27} strokeWidth={2} />
            </span>
            Qolym<span className="brand-period">.</span>
          </Link>
          <nav aria-label={t('Главная навигация', 'Негізгі навигация')}>
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={`nav-link ${isActive(n.href) ? 'active' : ''}`}
                aria-current={isActive(n.href) ? 'page' : undefined}
              >
                <n.icon size={21} />
                <span>{n.label}</span>
              </Link>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="sidebar-note">
              <div className="note-symbol">✳</div>
              <strong>
                {t('Понимание начинается', 'Түсіністік алғашқы')}
                <br />
                {t('с первого шага', 'қадамнан басталады')}
              </strong>
              <p>{t('Идём в вашем темпе.', 'Өз қарқыныңызбен жүріңіз.')}</p>
              <Link href="/learn">
                {t('Сделать первый шаг', 'Алғашқы қадам')}
                <ArrowUpRight size={17} />
              </Link>
            </div>
            <div className="sidebar-footer">
              Qolym · {t('Сделано для понимания', 'Түсіністік үшін жасалған')}
            </div>
          </div>
        </aside>
      )}
      <div className={`workspace ${isWelcome ? 'welcome-workspace' : ''}`}>
        <header className="topbar">
          <Link
            href="/welcome"
            className="header-brand"
            aria-label={t('Qolym — приветственная страница', 'Qolym — қош келдіңіз')}
          >
            Qolym.
          </Link>
          {!isWelcome && (
            <>
              <div className="breadcrumb">
                {t('Моё пространство', 'Менің кеңістігім')}
                <span>/</span>
                <strong>
                  {(pathname === '/history'
                    ? t('История общения', 'Қарым-қатынас тарихы')
                    : nav.find((n) => isActive(n.href))?.label) ||
                    (pathname === '/settings'
                      ? t('Настройки', 'Баптаулар')
                      : t('Мой профиль', 'Менің профилім'))}
                </strong>
              </div>
              <span className="early-badge">{t('РАННИЙ ДОСТУП', 'ЕРТЕ ҚОЛЖЕТІМДІЛІК')}</span>
            </>
          )}
          <div className="topbar-actions">
            <Link href="/learn" className="streak-small" title={t('Серия занятий', 'Оқу сериясы')}>
              <Flame size={20} />
              <b>{progress.streak}</b>
            </Link>
            <label className="language-select">
              <Globe2 size={17} />
              <span className="sr-only">{t('Язык интерфейса', 'Интерфейс тілі')}</span>
              <select value={locale} onChange={(e) => setLocale(e.target.value as 'ru' | 'kk')}>
                <option value="ru">Русский</option>
                <option value="kk">Қазақша</option>
              </select>
              <ChevronDown size={14} />
            </label>
            {user ? (
              <AccountDropdown key={`${pathname}:${user.id}`} user={user} />
            ) : (
              <button className="button button-small button-outline" onClick={openAuth}>
                {t('Войти', 'Кіру')}
                <ArrowRight size={15} />
              </button>
            )}
          </div>
        </header>
        {offline && (
          <div className="offline-banner" role="alert">
            {t(
              'Не удалось связаться с сервером. Ваш черновик остаётся на странице.',
              'Сервермен байланыс жоқ. Жобаңыз бетте қалады.',
            )}
            <button onClick={() => void refresh()}>{t('Повторить', 'Қайталау')}</button>
          </div>
        )}
        <main id="main" className="main-content">
          {children}
        </main>
        <footer className="main-footer">
          <span>© 2026 Qolym</span>
          <span>
            <ShieldCheck size={14} />
            {t('Ваше общение — под вашим контролем', 'Қарым-қатынасыңыз өз бақылауыңызда')}
          </span>
          <Link href="/settings">
            <Settings2 size={14} />
            {t('Настройки', 'Баптаулар')}
          </Link>
        </footer>
      </div>
      {!isWelcome && (
        <nav className="mobile-nav" aria-label={t('Мобильная навигация', 'Мобильді навигация')}>
          {nav.map((n) => (
            <Link
              key={n.href}
              className={isActive(n.href) ? 'active' : ''}
              href={n.href}
              aria-current={isActive(n.href) ? 'page' : undefined}
            >
              <n.icon size={22} />
              <span>{n.label}</span>
            </Link>
          ))}
        </nav>
      )}
      {authOpen && <AuthModal onClose={closeAuth} />}
    </>
  );
}
function AccountDropdown({ user }: { user: User }) {
  const { t, clearPrivateState, notify } = useApp();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const firstLink = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    if (!open) return;
    firstLink.current?.focus();
    function outside(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  async function logout() {
    setBusy(true);
    try {
      await api('auth/logout', { method: 'POST' });
      clearPrivateState();
      router.push('/welcome');
      notify(t('Вы вышли из аккаунта', 'Тіркелгіден шықтыңыз'));
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="account-dropdown"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="avatar"
        aria-label={t('Меню аккаунта', 'Тіркелгі мәзірі')}
        aria-expanded={open}
        aria-controls="account-panel"
        onClick={() => setOpen(!open)}
      >
        {user.display_name.slice(0, 1).toUpperCase()}
      </button>
      {open && (
        <div id="account-panel" className="account-panel">
          <div className="account-summary">
            <strong>{user.display_name}</strong>
            <span>{user.email}</span>
          </div>
          <nav aria-label={t('Аккаунт', 'Тіркелгі')}>
            <Link ref={firstLink} href="/profile" onClick={() => setOpen(false)}>
              <UserRound size={18} />
              {t('Мой профиль', 'Менің профилім')}
            </Link>
            <Link href="/settings" onClick={() => setOpen(false)}>
              <Settings2 size={18} />
              {t('Настройки', 'Баптаулар')}
            </Link>
          </nav>
          <button
            type="button"
            className="account-logout"
            disabled={busy}
            onClick={() => void logout()}
          >
            <LogOut size={18} />
            {busy ? t('Выходим…', 'Шығуда…') : t('Выйти', 'Шығу')}
          </button>
        </div>
      )}
    </div>
  );
}
function AuthModal({ onClose }: { onClose: () => void }) {
  const { t, setUser, refresh, notify, authMode } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [register, setRegister] = useState(authMode === 'register'),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(e.currentTarget);
    try {
      const body = {
        email: String(form.get('email') || '').trim(),
        password: form.get('password'),
        ...(register ? { display_name: form.get('display_name') } : {}),
      };
      await api<User>(`auth/${register ? 'register' : 'login'}`, {
        method: 'POST',
        body: json(body),
      });
      // Only unlock learning after the browser's session cookie is confirmed.
      setUser(await api<User>('auth/me'));
      await refresh();
      onClose();
      if (pathname === '/welcome') router.push('/learn');
      notify(t('Добро пожаловать в Qolym', 'Qolym-ға қош келдіңіз'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal
      title={
        register
          ? t('Ваш первый шаг', 'Сіздің алғашқы қадамыңыз')
          : t('Рады видеть вас', 'Сізді көргенімізге қуаныштымыз')
      }
      onClose={onClose}
    >
      <p className="muted">
        {t(
          'Сохраняйте прогресс и выбирайте, что останется в истории.',
          'Ілгерілеуді сақтап, тарихта не қалатынын таңдаңыз.',
        )}
      </p>
      <form onSubmit={submit} className="form-stack">
        {register && (
          <label>
            {t('Как вас зовут?', 'Есіміңіз кім?')}
            <input
              name="display_name"
              autoComplete="name"
              required
              minLength={2}
              maxLength={60}
              placeholder={t('Ваше имя', 'Есіміңіз')}
            />
          </label>
        )}
        <label>
          {t('Электронная почта', 'Электрондық пошта')}
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            maxLength={254}
            placeholder="you@example.com"
          />
        </label>
        <label>
          {t('Пароль', 'Құпиясөз')}
          <input
            type="password"
            name="password"
            autoComplete={register ? 'new-password' : 'current-password'}
            minLength={10}
            maxLength={128}
            required
            placeholder={t('Не менее 10 символов', 'Кемінде 10 таңба')}
          />
          <small className="auth-hint">{t('От 10 до 128 символов.', '10–128 таңба.')}</small>
        </label>
        {error && <ErrorBox message={error} />}
        <button className="button button-primary full" disabled={busy}>
          {busy
            ? t('Подождите…', 'Күтіңіз…')
            : register
              ? t('Создать аккаунт', 'Тіркелгі жасау')
              : t('Войти', 'Кіру')}
          <ArrowRight size={18} />
        </button>
      </form>
      <div className="auth-switch">
        <span>
          {register
            ? t('Уже есть аккаунт?', 'Тіркелгіңіз бар ма?')
            : t('Впервые здесь?', 'Мұнда алғаш ретсіз бе?')}
        </span>
        <button
          className="text-button"
          onClick={() => {
            setRegister(!register);
            setError('');
          }}
        >
          {register ? t('Войти', 'Кіру') : t('Зарегистрироваться', 'Тіркелу')}
        </button>
      </div>
      <p className="privacy-note">
        <ShieldCheck size={16} />
        {t(
          'История выключена по умолчанию. Камера не нужна для регистрации.',
          'Тарих әдепкіде өшірулі. Тіркелу үшін камера қажет емес.',
        )}
      </p>
    </Modal>
  );
}
