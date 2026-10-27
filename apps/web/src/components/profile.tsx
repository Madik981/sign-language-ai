'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ActivityWeek } from './activity-week';
import {
  UserRound,
  Flame,
  Star,
  CheckCircle2,
  Settings2,
  ArrowRight,
  ShieldCheck,
  Download,
  Trash2,
  LogOut,
  Globe2,
  Target,
  LockKeyhole,
  CalendarDays,
  BookOpen,
  ChevronRight,
} from 'lucide-react';
import { useApp } from './provider';
import { Select } from './select';
import { Loading, Empty, Modal, ErrorBox } from './ui';
import { MovingHighlight } from './moving-highlight';
import { api, json, type User } from '@/lib/api';
export function Profile({ settings = false }: { settings?: boolean }) {
  const {
    t,
    user,
    locale,
    progress,
    loading,
    openAuth,
    savePreferences,
    setUser,
    notify,
    clearPrivateState,
  } = useApp();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [remove, setRemove] = useState(false),
    [confirmation, setConfirmation] = useState('');
  const router = useRouter();
  const [pendingTab, setPendingTab] = useState<string | null>(null);
  const navigationTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (navigationTimer.current) clearTimeout(navigationTimer.current);
    },
    [],
  );
  useEffect(() => setPendingTab(null), [settings]);
  const activeTab = pendingTab ?? (settings ? 'settings' : 'profile');
  function navigateTab(tab: string) {
    if (navigationTimer.current) clearTimeout(navigationTimer.current);
    setPendingTab(tab);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      router.push('/' + tab);
    } else {
      navigationTimer.current = setTimeout(() => router.push('/' + tab), 260);
    }
  }
  async function action(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function update(values: Partial<User>) {
    await action(async () => {
      await savePreferences(values);
      notify(t('Настройки сохранены', 'Баптаулар сақталды'));
    });
  }
  async function rename(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = new FormData(e.currentTarget).get('display_name');
    await action(async () => {
      setUser(await api<User>('profile', { method: 'PATCH', body: json({ display_name: name }) }));
      notify(t('Имя обновлено', 'Есім жаңартылды'));
    });
  }
  if (loading) return <Loading />;
  if (!user)
    return (
      <>
        <h1 className="sr-only">{t('Профиль', 'Профиль')}</h1>
        <Empty
          icon={<UserRound size={36} />}
          heading={t('Пусть ваши шаги сохраняются', 'Қадамдарыңыз сақталсын')}
          body={t(
            'Создайте профиль для прогресса и добровольной истории. Для переводчика и словаря регистрация не обязательна.',
            'Ілгерілеу мен ерікті тарих үшін профиль жасаңыз. Аудармашы мен сөздік үшін тіркелу міндетті емес.',
          )}
        >
          <button className="button button-primary" onClick={openAuth}>
            {t('Войти или создать аккаунт', 'Кіру немесе тіркелгі жасау')}
            <ArrowRight size={17} />
          </button>
        </Empty>
      </>
    );
  return (
    <>
      <h1 className="sr-only">
        {settings ? t('Настройки', 'Баптаулар') : t('Профиль', 'Профиль')}
      </h1>
      <div className="profile-header panel">
        <div className="profile-avatar">{user.display_name.slice(0, 1).toUpperCase()}</div>
        <div>
          <h2>{user.display_name}</h2>
          <p>{user.email}</p>
          <span className="pill pale">{t('Исследователь нового', 'Жаңалықты зерттеуші')}</span>
        </div>
        <button
          className="button button-outline"
          disabled={busy}
          onClick={() =>
            void action(async () => {
              await api('auth/logout', { method: 'POST' });
              clearPrivateState();
            })
          }
        >
          <LogOut size={17} />
          {t('Выйти', 'Шығу')}
        </button>
      </div>
      <MovingHighlight
        className="profile-tabs"
        as="nav"
        activeKey={activeTab}
        label={t('Разделы аккаунта', 'Тіркелгі бөлімдері')}
      >
        <Link
          className={activeTab === 'profile' ? 'active' : ''}
          data-active={activeTab === 'profile'}
          aria-current={!settings ? 'page' : undefined}
          href="/profile"
          onNavigate={(event) => {
            event.preventDefault();
            navigateTab('profile');
          }}
        >
          {t('Мой прогресс', 'Менің ілгерілеуім')}
        </Link>
        <Link
          className={activeTab === 'settings' ? 'active' : ''}
          data-active={activeTab === 'settings'}
          aria-current={settings ? 'page' : undefined}
          href="/settings"
          onNavigate={(event) => {
            event.preventDefault();
            navigateTab('settings');
          }}
        >
          {t('Настройки и приватность', 'Баптаулар мен құпиялық')}
        </Link>
        <Link
          href="/history"
          data-active={activeTab === 'history'}
          onNavigate={(event) => {
            event.preventDefault();
            navigateTab('history');
          }}
        >
          {t('История общения', 'Қарым-қатынас тарихы')}
        </Link>
      </MovingHighlight>
      {error && <ErrorBox message={error} />}{' '}
      {!settings ? (
        <>
          <div className="stats-grid">
            <div className="panel stat-card">
              <span className="icon-tile peach">
                <Flame size={25} />
              </span>
              <strong>{progress.streak}</strong>
              <span>{t('дней подряд', 'күн қатарынан')}</span>
            </div>
            <div className="panel stat-card">
              <span className="icon-tile sand">
                <Star size={25} />
              </span>
              <strong>{progress.xp}</strong>
              <span>{t('очков опыта', 'тәжірибе ұпайы')}</span>
            </div>
            <div className="panel stat-card">
              <span className="icon-tile mint">
                <CheckCircle2 size={25} />
              </span>
              <strong>{progress.completed.length}</strong>
              <span>{t('уроков пройдено', 'сабақ аяқталды')}</span>
            </div>
          </div>
          <div className="profile-grid">
            <section className="panel weekly-card">
              <div className="section-heading">
                <h2>{t('Ваш ритм', 'Сіздің ырғағыңыз')}</h2>
                <CalendarDays size={21} />
              </div>
              <ActivityWeek activeDays={progress.active_days} locale={locale} />
              <p className="small-muted">
                {t(
                  'День занятий считается по времени Казахстана (UTC+5).',
                  'Оқу күні Қазақстан уақытымен (UTC+5) есептеледі.',
                )}
              </p>
            </section>
            <section className="panel achievement">
              <span className={`achievement-icon ${progress.completed.length ? 'unlocked' : ''}`}>
                {progress.completed.length ? <Star size={30} /> : <LockKeyhole size={30} />}
              </span>
              <h2>{t('Первый шаг', 'Алғашқы қадам')}</h2>
              <p>
                {progress.completed.length
                  ? t(
                      'Вы завершили первый вводный урок. Начало положено!',
                      'Алғашқы кіріспе сабақты аяқтадыңыз. Бастама жасалды!',
                    )
                  : t(
                      'Завершите один вводный урок, чтобы открыть первое достижение.',
                      'Алғашқы жетістік үшін бір кіріспе сабақты аяқтаңыз.',
                    )}
              </p>
              <Link href="/learn" className="text-link">
                {t('Продолжить обучение', 'Оқуды жалғастыру')}
                <ArrowRight size={17} />
              </Link>
            </section>
          </div>
          <div className="notice">
            <BookOpen size={20} />
            <p>
              {t(
                'Прогресс сейчас относится к знакомству с приложением. Он не измеряет владение жестовым языком.',
                'Қазіргі ілгерілеу қолданбамен танысуға қатысты. Ол ым тілін меңгеруді өлшемейді.',
              )}
            </p>
          </div>
        </>
      ) : (
        <div className="settings-grid">
          <section className="panel settings-panel">
            <h2>
              <UserRound size={21} />
              {t('Личные настройки', 'Жеке баптаулар')}
            </h2>
            <form onSubmit={rename} className="name-form">
              <label>
                {t('Имя в профиле', 'Профильдегі есім')}
                <input
                  key={user.display_name}
                  name="display_name"
                  defaultValue={user.display_name}
                  minLength={2}
                  maxLength={60}
                  required
                />
              </label>
              <button className="button button-outline" disabled={busy}>
                {t('Сохранить', 'Сақтау')}
              </button>
            </form>
            <label className="setting-row">
              <span>
                <strong>{t('Язык интерфейса', 'Интерфейс тілі')}</strong>
                <small>
                  {t('Кнопки, меню и объяснения', 'Түймелер, мәзірлер мен түсіндірмелер')}
                </small>
              </span>
              <Select
                disabled={busy}
                value={user.ui_locale}
                onChange={(value) => void update({ ui_locale: value as 'ru' | 'kk' })}
              >
                <option value="ru">Русский</option>
                <option value="kk">Қазақша</option>
              </Select>
            </label>
            <label className="setting-row">
              <span>
                <strong>{t('Язык результата', 'Нәтиже тілі')}</strong>
                <small>{t('Отдельно от языка интерфейса', 'Интерфейс тілінен бөлек')}</small>
              </span>
              <Select
                disabled={busy}
                value={user.output_locale}
                onChange={(value) => void update({ output_locale: value as 'ru' | 'kk' })}
              >
                <option value="ru">Русский</option>
                <option value="kk">Қазақша</option>
              </Select>
            </label>
            <label className="setting-row">
              <span>
                <strong>{t('Жестовый трек', 'Ым тілі бағыты')}</strong>
                <small>{t('Оба трека в подготовке', 'Екі бағыт та дайындалуда')}</small>
              </span>
              <Select
                disabled={busy}
                value={user.sign_language}
                onChange={(value) => void update({ sign_language: value as 'rsl' | 'krsl' })}
              >
                <option value="rsl">РЖЯ</option>
                <option value="krsl">KRSL</option>
              </Select>
            </label>
            <label className="setting-row">
              <span>
                <strong>{t('Ежедневная цель', 'Күнделікті мақсат')}</strong>
                <small>
                  {t('Можно изменить в любое время', 'Кез келген уақытта өзгертуге болады')}
                </small>
              </span>
              <Select
                disabled={busy}
                value={user.daily_goal}
                onChange={(value) => void update({ daily_goal: Number(value) })}
              >
                <option value={1}>1 {t('урок', 'сабақ')}</option>
                <option value={2}>2 {t('урока', 'сабақ')}</option>
                <option value={3}>3 {t('урока', 'сабақ')}</option>
              </Select>
            </label>
          </section>
          <section className="panel settings-panel">
            <h2>
              <ShieldCheck size={21} />
              {t('Ваши данные — ваш выбор', 'Деректеріңіз — өз таңдауыңыз')}
            </h2>
            <label className="setting-row">
              <span>
                <strong>{t('Сохранять историю', 'Тарихты сақтау')}</strong>
                <small>
                  {t(
                    'Разрешить сохранение сообщений по кнопке «Сохранить»',
                    '«Сақтау» түймесі арқылы хабарламаларды сақтауға рұқсат беру',
                  )}
                </small>
              </span>
              <input
                className="switch"
                type="checkbox"
                checked={user.save_history}
                disabled={busy}
                onChange={(e) => void update({ save_history: e.target.checked })}
              />
            </label>
            <p className="privacy-explanation">
              {t(
                'Включая историю, вы соглашаетесь хранить выбранный текст, язык и время сообщения в вашем аккаунте (согласие history-v1). Выключение прекращает новые сохранения. Старые записи можно удалить в истории.',
                'Тарихты қосу арқылы таңдалған мәтінді, тілді және хабарлама уақытын тіркелгіңізде сақтауға келісесіз (history-v1 келісімі). Өшіру жаңа сақтауды тоқтатады. Ескі жазбаларды тарихта жоюға болады.',
              )}
            </p>
            <div className="setting-row">
              <span>
                <strong>{t('Облачная обработка видео', 'Бейнені бұлтта өңдеу')}</strong>
                <small>
                  {t('Недоступна · видео не отправляется', 'Қолжетімсіз · бейне жіберілмейді')}
                </small>
              </span>
              <LockKeyhole size={19} />
            </div>
            <div className="setting-row">
              <span>
                <strong>{t('Записи для обучения модели', 'Модельді оқыту жазбалары')}</strong>
                <small>
                  {t(
                    'Сбор выключен · потребуется отдельное согласие',
                    'Жинау өшірулі · бөлек келісім қажет',
                  )}
                </small>
              </span>
              <LockKeyhole size={19} />
            </div>
            <button
              className="settings-action"
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  const data = await api('account/export');
                  const url = URL.createObjectURL(
                    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
                  );
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'qolym-my-data.json';
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(url), 1000);
                })
              }
            >
              <Download size={18} />
              {t('Скачать мои данные', 'Деректерімді жүктеу')}
              <ChevronRight size={17} />
            </button>
            <button
              className="settings-action danger-text"
              disabled={busy}
              onClick={() => {
                setRemove(true);
                setConfirmation('');
              }}
            >
              <Trash2 size={18} />
              {t('Удалить аккаунт и данные', 'Тіркелгі мен деректерді жою')}
              <ChevronRight size={17} />
            </button>
          </section>
        </div>
      )}
      {remove && (
        <Modal
          title={t('Удалить аккаунт?', 'Тіркелгі жойылсын ба?')}
          onClose={() => {
            if (!busy) setRemove(false);
          }}
        >
          <p>
            {t(
              'Профиль, история, исправления, согласия и прогресс будут удалены без возможности восстановления.',
              'Профиль, тарих, түзетулер, келісімдер және ілгерілеу қалпына келтіру мүмкіндігінсіз жойылады.',
            )}
          </p>
          <label className="form-stack">
            {t('Введите вашу почту для подтверждения', 'Растау үшін поштаңызды енгізіңіз')}
            <input
              type="email"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
            />
          </label>
          {error && <ErrorBox message={error} />}
          <div className="modal-actions">
            <button
              className="button button-outline"
              disabled={busy}
              onClick={() => setRemove(false)}
            >
              {t('Оставить аккаунт', 'Тіркелгіні қалдыру')}
            </button>
            <button
              className="button button-danger"
              disabled={busy || confirmation !== user.email}
              onClick={() =>
                void action(async () => {
                  await api('account', { method: 'DELETE' });
                  setRemove(false);
                  clearPrivateState();
                  notify(t('Аккаунт и данные удалены', 'Тіркелгі мен деректер жойылды'));
                })
              }
            >
              {t('Удалить', 'Жою')}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
