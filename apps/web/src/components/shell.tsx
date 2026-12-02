'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  LogOut,
  BookOpen,
  UserRound,
  ArrowUpRight,
  ArrowRight,
  ShieldCheck,
  Settings2,
  X,
} from './icons';
import { useApp } from './provider';
import { Modal, ErrorBox, Loading } from './ui';
import { AdminAccounts } from './admin-accounts';
import { MovingHighlight } from './moving-highlight';
import { HeaderTools } from './header-tools';
import { AccountHeader } from './account-header';
import { NewIndicator } from './new-indicator';
import { SectionIcon, type SectionIconName } from './section-icon';
import { BrandMark } from './brand-mark';
import { api, json, type User } from '@/lib/api';
export function Shell({ children }: { children: ReactNode }) {
  const { t, user, loading, openAuth, authOpen, closeAuth, offline, refresh, isUnread, markRead } =
    useApp();
  const [guestBannerDismissed, setGuestBannerDismissed] = useState(false);
  const bannerDismissed = user ? !isUnread('banner:learning') : guestBannerDismissed;
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (user?.role === 'admin' && pathname !== '/admin') router.replace('/admin');
  }, [pathname, user?.role, router]);
  if (loading) return <Loading />;
  if (!user && offline)
    return (
      <ErrorBox
        message={t('Не удалось проверить сессию.', 'Сеансты тексеру мүмкін болмады.')}
        retry={() => void refresh()}
      />
    );
  if (user?.role === 'admin') return <AdminAccounts key={user.id} user={user} />;
  const isWelcome = pathname === '/welcome';
  const isLesson = pathname.startsWith('/learn/');
  const nav: { href: string; label: string; icon: SectionIconName }[] = [
    { href: '/learn', label: t('Обучение', 'Оқу'), icon: 'learn' },
    { href: '/translate', label: t('Переводчик', 'Аудармашы'), icon: 'translate' },
    { href: '/dictionary', label: t('Словарь', 'Сөздік'), icon: 'dictionary' },
    { href: '/quests', label: t('Задания', 'Тапсырмалар'), icon: 'quests' },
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
      {!isWelcome && !isLesson && (
        <aside className="sidebar">
          <Link
            href="/welcome"
            className="brand"
            aria-label={t('Qolym - приветственная страница', 'Qolym - қош келдіңіз')}
          >
            <BrandMark />
            <span className="brand-wordmark">
              Qolym<span className="brand-period">.</span>
            </span>
          </Link>
          <MovingHighlight
            as="nav"
            className="sidebar-nav"
            activeKey={pathname}
            label={t('Главная навигация', 'Негізгі навигация')}
          >
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={`nav-link ${isActive(n.href) ? 'active' : ''}`}
                aria-current={isActive(n.href) ? 'page' : undefined}
                data-active={isActive(n.href)}
                onClick={() => markRead(`section:${n.href.slice(1)}`)}
              >
                <SectionIcon name={n.icon} size={24} />
                <span>{n.label}</span>
                <NewIndicator unread={isUnread(`section:${n.href.slice(1)}`)} />
              </Link>
            ))}
          </MovingHighlight>
          <div className="sidebar-bottom">
            {!loading && !bannerDismissed && (
              <div className="sidebar-note">
                <button
                  className="icon-button sidebar-note-close"
                  aria-label={t('Скрыть баннер обучения', 'Оқу баннерін жасыру')}
                  onClick={() =>
                    user ? markRead('banner:learning') : setGuestBannerDismissed(true)
                  }
                >
                  <X size={16} />
                </button>
                <div className="note-symbol" aria-hidden="true">
                  <BookOpen size={28} />
                </div>
                <strong>
                  {t('Понимание начинается', 'Түсіністік алғашқы')}
                  <br />
                  {t('с первого шага', 'қадамнан басталады')}
                </strong>
                <p>{t('Идём в вашем темпе.', 'Өз қарқыныңызбен жүріңіз.')}</p>
                <Link href="/learn" onClick={() => markRead('section:learn')}>
                  {t('Сделать первый шаг', 'Алғашқы қадам')}
                  <ArrowUpRight size={17} />
                </Link>
              </div>
            )}
            <div className="sidebar-footer">
              © 2026 Qolym - {t('Сделано для понимания', 'Түсіністік үшін жасалған')}
            </div>
          </div>
        </aside>
      )}
      <div
        className={`workspace ${isWelcome ? 'welcome-workspace' : ''} ${isLesson ? 'lesson-workspace' : ''}`}
      >
        {!isLesson && (
          <header className="topbar">
            <Link
              href="/welcome"
              className="header-brand"
              aria-label={t('Qolym - приветственная страница', 'Qolym - қош келдіңіз')}
            >
              <span className="header-brand-content">
                <BrandMark />
                <span className="brand-wordmark">
                  Qolym<span className="brand-period">.</span>
                </span>
              </span>
            </Link>
            {!isWelcome && !isLesson && (
              <span className="early-badge">{t('РАННИЙ ДОСТУП', 'ЕРТЕ ҚОЛЖЕТІМДІЛІК')}</span>
            )}
            <div className="topbar-actions">
              <HeaderTools key={`tools:${pathname}:${user?.id ?? 'guest'}`} />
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
        )}
        {offline && (
          <div className="offline-banner" role="alert">
            {t(
              'Не удалось связаться с сервером. Ваш черновик остаётся на странице.',
              'Сервермен байланыс жоқ. Жобаңыз бетте қалады.',
            )}
            <button onClick={() => void refresh()}>{t('Повторить', 'Қайталау')}</button>
          </div>
        )}
        <main id="main" className={isLesson ? 'lesson-main' : 'main-content'}>
          {(pathname === '/profile' || pathname === '/settings') && <AccountHeader />}
          {children}
        </main>
        {isWelcome && (
          <footer className="main-footer">
            <span>© 2026 Qolym</span>
            <span>
              <ShieldCheck size={14} />
              {t('Ваше общение - под вашим контролем', 'Қарым-қатынасыңыз өз бақылауыңызда')}
            </span>
            <Link href="/settings">
              <Settings2 size={14} />
              {t('Настройки', 'Баптаулар')}
            </Link>
          </footer>
        )}
      </div>
      {!isWelcome && !isLesson && (
        <MovingHighlight
          as="nav"
          className="mobile-nav"
          activeKey={pathname}
          label={t('Мобильная навигация', 'Мобильді навигация')}
        >
          {nav.map((n) => (
            <Link
              key={n.href}
              className={isActive(n.href) ? 'active' : ''}
              href={n.href}
              aria-current={isActive(n.href) ? 'page' : undefined}
              data-active={isActive(n.href)}
              onClick={() => markRead(`section:${n.href.slice(1)}`)}
            >
              <SectionIcon name={n.icon} size={24} />
              <span>{n.label}</span>
              <NewIndicator unread={isUnread(`section:${n.href.slice(1)}`)} />
            </Link>
          ))}
        </MovingHighlight>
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
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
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
    <div className="account-dropdown" ref={root}>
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
            {busy ? t('Выходим...', 'Шығуда...') : t('Выйти', 'Шығу')}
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
      const me = await api<User>('auth/me');
      setUser(me);
      await refresh();
      onClose();
      if (me.role === 'admin') router.replace('/admin');
      else if (register) router.push('/learn/alphabet-practice');
      else if (pathname === '/welcome') router.push('/learn');
      if (!register && !pathname.startsWith('/learn/'))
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
          <small className="auth-hint">{t('От 10 до 128 символов.', '10-128 таңба.')}</small>
        </label>
        {error && <ErrorBox message={error} />}
        <button className="button button-primary full" disabled={busy}>
          {busy
            ? t('Подождите...', 'Күтіңіз...')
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
