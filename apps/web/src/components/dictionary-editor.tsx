'use client';
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { api, ApiError, json, type Sign, type SignDraft } from '@/lib/api';
import { useApp } from './provider';
import {
  ChevronLeft,
  Hand,
  Info,
  LockKeyhole,
  MessageCircle,
  Pencil,
  Play,
  Search,
  Text,
  Trash2,
} from './icons';
import { Empty, ErrorBox, Loading, Modal } from './ui';
import { Select } from './select';

type Draft = SignDraft;
type DraftFields = Pick<Sign, 'sign_language' | 'kind' | 'category' | 'labels' | 'description'>;
type Action = { mode: 'create' } | { mode: 'edit' | 'delete'; draft: Draft };
const categories = {
  greetings: ['Приветствия', 'Сәлемдесу'],
  introductions: ['Знакомство', 'Танысу'],
  daily: ['Каждый день', 'Күн сайын'],
  alphabet: ['Алфавит', 'Әліпби'],
} as const;
const kinds = {
  word: ['Слово', 'Сөз'],
  letter: ['Буква', 'Әріп'],
  phrase: ['Фраза', 'Сөйлем'],
} as const;
const tones: Record<string, string> = {
  greetings: 'tone-0',
  alphabet: 'tone-1',
  daily: 'tone-2',
  introductions: 'tone-3',
};

export function DictionaryEditor() {
  const { user, loading, t, openAuth } = useApp();
  return (
    <>
      <Link href="/dictionary" className="text-link editor-back">
        <ChevronLeft size={16} />
        {t('Словарь', 'Сөздік')}
      </Link>
      {loading ? (
        <Loading />
      ) : user?.role === 'editor' ? (
        <DraftList key={user.id} />
      ) : (
        <Empty
          icon={<LockKeyhole size={32} />}
          heading={t('Раздел редактора', 'Редактор бөлімі')}
          body={
            user
              ? t(
                  'Для управления черновиками нужна роль редактора.',
                  'Жобаларды басқару үшін редактор рөлі қажет.',
                )
              : t(
                  'Войдите в аккаунт редактора, чтобы открыть черновики словаря.',
                  'Сөздік жобаларын ашу үшін редактор аккаунтына кіріңіз.',
                )
          }
        >
          {!user && (
            <button className="button button-primary" onClick={openAuth}>
              {t('Войти', 'Кіру')}
            </button>
          )}
        </Empty>
      )}
    </>
  );
}

function DraftList() {
  const { t, locale, refresh, notify } = useApp();
  const [items, setItems] = useState<Draft[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [reload, setReload] = useState(0);
  const [query, setQuery] = useState('');
  const [action, setAction] = useState<Action | null>(null);
  const otherLocale = locale === 'ru' ? 'kk' : 'ru';

  useEffect(() => {
    let active = true;
    setLoadError('');
    setItems(null);
    api<{ items: Draft[] }>('editor/drafts')
      .then((result) => {
        if (active) setItems(result.items);
      })
      .catch((err: Error) => {
        if (!active) return;
        setLoadError(err.message);
        if (err instanceof ApiError && [401, 403].includes(err.status)) void refresh();
      });
    return () => {
      active = false;
    };
  }, [reload, refresh]);

  const matches = items?.filter((d) =>
    Object.values(d.labels).some((label) =>
      label.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
  return (
    <>
      <header className="catalog-banner draft-header">
        <div className="icon-tile lavender">
          <Pencil size={27} />
        </div>
        <div>
          <h1>{t('Черновики словаря', 'Сөздік жобалары')}</h1>
          <p>
            {t(
              'Карточка получает отметку «Проверено» только после языковой проверки.',
              'Карточка тілдік тексеруден өткен соң ғана «Тексерілген» белгісін алады.',
            )}
          </p>
        </div>
        <button className="button button-primary" onClick={() => setAction({ mode: 'create' })}>
          {t('Создать черновик', 'Жоба жасау')}
        </button>
      </header>
      <div className="draft-toolbar">
        <label className="search-input">
          <Search size={20} />
          <span className="sr-only">{t('Поиск по черновикам', 'Жобаларды іздеу')}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('Поиск по названию', 'Атауы бойынша іздеу')}
          />
        </label>
        {matches && (
          <span className="dictionary-count" role="status">
            {t('Карточек', 'Карточкалар')}: {matches.length}
          </span>
        )}
      </div>
      {loadError ? (
        <ErrorBox message={loadError} retry={() => setReload((n) => n + 1)} />
      ) : !matches ? (
        <Loading />
      ) : matches.length === 0 ? (
        <Empty
          icon={<Search size={32} />}
          heading={
            query
              ? t('Ничего не найдено', 'Ештеңе табылмады')
              : t('Черновиков пока нет', 'Әзірге жоба жоқ')
          }
          body={
            query
              ? t('Попробуйте другое название.', 'Басқа атауды енгізіп көріңіз.')
              : t('Создайте первую карточку словаря.', 'Сөздіктің алғашқы карточкасын жасаңыз.')
          }
        />
      ) : (
        <ul className="draft-list">
          {matches.map((d) => {
            const Glyph = d.kind === 'word' ? Hand : d.kind === 'letter' ? Text : MessageCircle;
            const category = categories[d.category as keyof typeof categories];
            return (
              <li key={d.id}>
                <div className={`icon-tile ${tones[d.category] || 'lavender'}`}>
                  <Glyph size={23} />
                </div>
                <div className="draft-name">
                  <strong lang={locale}>{d.labels[locale]}</strong>
                  <span lang={otherLocale}>{d.labels[otherLocale]}</span>
                  {d.review_note && (
                    <span className="draft-review-flag">{t('На доработке', 'Түзету қажет')}</span>
                  )}
                </div>
                <div className="draft-meta">
                  <strong>{category ? t(category[0], category[1]) : d.category}</strong>
                  <span>
                    {d.sign_language === 'rsl' ? t('РЖЯ', 'RSL') : 'KRSL'} -{' '}
                    {t(kinds[d.kind][0], kinds[d.kind][1])}
                  </span>
                </div>
                <div className="draft-actions">
                  <button
                    className="icon-button"
                    onClick={() => setAction({ mode: 'edit', draft: d })}
                    aria-label={`${t('Изменить', 'Өңдеу')} - ${d.labels[locale]}`}
                    title={t('Изменить', 'Өңдеу')}
                  >
                    <Pencil size={19} />
                  </button>
                  <button
                    className="icon-button"
                    onClick={() => setAction({ mode: 'delete', draft: d })}
                    aria-label={`${t('Удалить', 'Жою')} - ${d.labels[locale]}`}
                    title={t('Удалить', 'Жою')}
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {action && (
        <DraftDialog
          action={action}
          close={() => setAction(null)}
          reload={() => setReload((n) => n + 1)}
          saved={() => {
            setAction(null);
            if (action.mode === 'create') setQuery('');
            setReload((n) => n + 1);
            void refresh();
            notify(
              action.mode === 'delete'
                ? t('Черновик удалён', 'Жоба жойылды')
                : t('Черновик сохранён', 'Жоба сақталды'),
            );
          }}
        />
      )}
    </>
  );
}

function DraftDialog({
  action,
  close,
  saved,
  reload,
}: {
  action: Action;
  close: () => void;
  saved: () => void;
  reload: () => void;
}) {
  const { t, locale, track, refresh } = useApp();
  const source = action.mode === 'create' ? null : action.draft;
  const [fields, setFields] = useState<DraftFields>(() => ({
    labels: source?.labels ?? { ru: '', kk: '' },
    description: source?.description ?? { ru: '', kk: '' },
    kind: source?.kind ?? 'word',
    category: source?.category ?? 'greetings',
    sign_language: source?.sign_language ?? track,
  }));
  const [busy, setBusy] = useState(false);
  const [video, setVideo] = useState(source?.video_url ?? '');
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const removing = action.mode === 'delete';
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || stale) return;
    setBusy(true);
    setError('');
    try {
      await api(source ? `editor/drafts/${encodeURIComponent(source.id)}` : 'editor/drafts', {
        method: removing ? 'DELETE' : source ? 'PUT' : 'POST',
        body: json(
          removing
            ? { revision: source!.revision }
            : source
              ? { ...fields, video_url: video.trim() || null, revision: source.revision }
              : { ...fields, video_url: video.trim() || null },
        ),
      });
      saved();
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.status === 409) {
        setStale(true);
        reload();
        setError(
          t(
            'Карточка уже изменилась. Закройте окно и откройте свежую версию из списка.',
            'Карточка өзгерді. Терезені жауып, тізімнен жаңа нұсқасын ашыңыз.',
          ),
        );
      } else {
        setError((err as Error).message);
        if (err instanceof ApiError && [401, 403].includes(err.status)) void refresh();
      }
    }
  }
  return (
    <Modal
      wide={!removing}
      className="draft-dialog"
      icon={
        <span className={`icon-tile ${removing ? 'peach' : 'lavender'}`}>
          {removing ? <Trash2 size={21} /> : <Pencil size={22} />}
        </span>
      }
      title={
        removing
          ? t('Удалить черновик?', 'Жобаны жою керек пе?')
          : source
            ? t('Изменить черновик', 'Жобаны өңдеу')
            : t('Новый черновик', 'Жаңа жоба')
      }
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form className="form-stack draft-form" onSubmit={submit}>
        <div className="draft-dialog-body">
          {removing ? (
            <p>
              {t('Из словаря будет удалена карточка', 'Сөздіктен жойылатын карточка')} «
              {source!.labels[locale]}».
            </p>
          ) : (
            <>
              {source?.review_note && (
                <div className="notice draft-review-note">
                  <Info size={20} />
                  <div>
                    <strong>{t('Замечание проверяющего', 'Тексерушінің ескертпесі')}</strong>
                    <p>{source.review_note}</p>
                  </div>
                </div>
              )}
              <div className="draft-languages">
                {(['ru', 'kk'] as const).map((lang) => (
                  <fieldset key={lang}>
                    <legend>
                      {lang === 'ru'
                        ? t('На русском', 'Орыс тілінде')
                        : t('На казахском', 'Қазақ тілінде')}
                    </legend>
                    <label>
                      {t('Название', 'Атауы')}
                      <input
                        lang={lang}
                        required
                        maxLength={100}
                        value={fields.labels[lang]}
                        onChange={(e) =>
                          setFields({
                            ...fields,
                            labels: { ...fields.labels, [lang]: e.target.value },
                          })
                        }
                      />
                    </label>
                    <label>
                      {t('Значение и контекст', 'Мағынасы мен мәнмәтіні')}
                      <textarea
                        lang={lang}
                        required
                        maxLength={2000}
                        rows={3}
                        value={fields.description[lang]}
                        onChange={(e) =>
                          setFields({
                            ...fields,
                            description: { ...fields.description, [lang]: e.target.value },
                          })
                        }
                      />
                    </label>
                  </fieldset>
                ))}
              </div>
              <div className="draft-classification">
                <div>
                  <span>{t('Жестовый трек', 'Ым тілі бағыты')}</span>
                  <Select
                    label={t('Жестовый трек', 'Ым тілі бағыты')}
                    value={fields.sign_language}
                    onChange={(value) =>
                      setFields({ ...fields, sign_language: value as Sign['sign_language'] })
                    }
                  >
                    <option value="rsl">{t('РЖЯ', 'RSL')}</option>
                    <option value="krsl">KRSL</option>
                  </Select>
                </div>
                <div>
                  <span>{t('Тема', 'Тақырып')}</span>
                  <Select
                    label={t('Тема', 'Тақырып')}
                    value={fields.category}
                    onChange={(value) => setFields({ ...fields, category: value })}
                  >
                    {Object.entries(categories).map(([key, [ru, kk]]) => (
                      <option key={key} value={key}>
                        {t(ru, kk)}
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <span>{t('Тип карточки', 'Карточка түрі')}</span>
                  <Select
                    label={t('Тип карточки', 'Карточка түрі')}
                    value={fields.kind}
                    onChange={(value) => setFields({ ...fields, kind: value as Sign['kind'] })}
                  >
                    {Object.entries(kinds).map(([key, [ru, kk]]) => (
                      <option key={key} value={key}>
                        {t(ru, kk)}
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
              <label className="draft-video-field">
                <span className="draft-field-heading">
                  <Play size={17} />
                  {t('Ссылка на эталонное видео', 'Үлгі бейнеге сілтеме')}
                </span>
                <input
                  value={video}
                  onChange={(event) => setVideo(event.target.value)}
                  maxLength={2048}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="https://..."
                />
                <span className="small-muted">
                  {t(
                    'Добавьте прямую ссылку на видео, разрешённое к публикации.',
                    'Жариялауға рұқсат етілген бейненің тікелей сілтемесін қосыңыз.',
                  )}
                </span>
              </label>
            </>
          )}
        </div>
        {error && <ErrorBox message={error} />}
        <div className="modal-actions">
          <button type="button" className="button button-outline" onClick={close} disabled={busy}>
            {t('Отмена', 'Бас тарту')}
          </button>
          <button
            className={`button ${removing ? 'button-danger' : 'button-primary'}`}
            disabled={busy || stale}
          >
            {removing
              ? t('Удалить', 'Жою')
              : source?.review_note
                ? t('Сохранить и отправить на проверку', 'Сақтап, тексеруге жіберу')
                : t('Сохранить черновик', 'Жобаны сақтау')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
