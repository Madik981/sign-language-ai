'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type FormEvent, type ReactNode } from 'react';
import {
  LayoutDashboard,
  ScanLine,
  BookOpen,
  GraduationCap,
  History,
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
  const nav = [
    { href: '/', label: t('Обзор', 'Шолу'), icon: LayoutDashboard },
    { href: '/translate', label: t('Переводчик', 'Аудармашы'), icon: ScanLine },
    { href: '/learn', label: t('Обучение', 'Оқу'), icon: GraduationCap },
    { href: '/dictionary', label: t('Словарь', 'Сөздік'), icon: BookOpen },
    { href: '/history', label: t('История', 'Тарих'), icon: History },
  ];
  return (
    <>
      <a href="#main" className="skip-link">
        {t('К содержимому', 'Мазмұнға өту')}
      </a>
      <aside className="sidebar">
        <Link href="/" className="brand" aria-label="Signa">
          <span className="brand-icon">
            <Hand size={27} strokeWidth={2} />
          </span>
          signa<span className="brand-period">.</span>
        </Link>
        <div className="sidebar-caption">
          {t('ПРОСТРАНСТВО ОБЩЕНИЯ', 'ҚАРЫМ-ҚАТЫНАС КЕҢІСТІГІ')}
        </div>
        <nav aria-label={t('Главная навигация', 'Негізгі навигация')}>
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`nav-link ${pathname === n.href || (n.href === '/learn' && pathname.startsWith('/learn/')) ? 'active' : ''}`}
              aria-current={pathname === n.href ? 'page' : undefined}
            >
              <n.icon size={21} />
              <span>{n.label}</span>
              {n.href === '/translate' && <span className="nav-dot" />}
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
          <Link className={`nav-link ${pathname === '/profile' ? 'active' : ''}`} href="/profile">
            <UserRound size={20} />
            {t('Мой профиль', 'Менің профилім')}
          </Link>
          <div className="sidebar-footer">
            Signa · {t('Сделано для понимания', 'Түсіністік үшін жасалған')}
          </div>
        </div>
      </aside>
      <div className="workspace">
        <header className="topbar">
          <div className="breadcrumb">
            {t('Моё пространство', 'Менің кеңістігім')}
            <span>/</span>
            <strong>
              {nav.find((n) => n.href === pathname)?.label || t('Мой профиль', 'Менің профилім')}
            </strong>
          </div>
          <span className="early-badge">{t('РАННИЙ ДОСТУП', 'ЕРТЕ ҚОЛЖЕТІМДІЛІК')}</span>
          <div className="topbar-actions">
            <Link
              href="/profile"
              className="streak-small"
              title={t('Серия занятий', 'Оқу сериясы')}
            >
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
              <Link
                href="/profile"
                className="avatar"
                aria-label={t('Открыть профиль', 'Профильді ашу')}
              >
                {user.display_name.slice(0, 1).toUpperCase()}
              </Link>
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
          <span>© 2026 Signa</span>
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
      <nav className="mobile-nav" aria-label={t('Мобильная навигация', 'Мобильді навигация')}>
        {nav.slice(0, 4).map((n) => (
          <Link key={n.href} className={pathname === n.href ? 'active' : ''} href={n.href}>
            <n.icon size={22} />
            <span>{n.label}</span>
          </Link>
        ))}
        <Link href="/profile" className={pathname === '/profile' ? 'active' : ''}>
          <UserRound size={22} />
          <span>{t('Профиль', 'Профиль')}</span>
        </Link>
      </nav>
      {authOpen && <AuthModal onClose={closeAuth} />}
    </>
  );
}
function AuthModal({ onClose }: { onClose: () => void }) {
  const { t, setUser, refresh, notify } = useApp();
  const [register, setRegister] = useState(false),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const form = new FormData(e.currentTarget);
    try {
      const body = {
        email: form.get('email'),
        password: form.get('password'),
        ...(register ? { display_name: form.get('display_name') } : {}),
      };
      setUser(
        await api<User>(`auth/${register ? 'register' : 'login'}`, {
          method: 'POST',
          body: json(body),
        }),
      );
      await refresh();
      onClose();
      notify(t('Добро пожаловать в Signa', 'Signa-ға қош келдіңіз'));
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
