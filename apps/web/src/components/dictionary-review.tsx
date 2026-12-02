'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { api, ApiError, json, type SignDraft } from '@/lib/api';
import {
  ChevronLeft,
  Check,
  Info,
  LockKeyhole,
  Play,
  Search,
  ShieldCheck,
  VideoOff,
} from './icons';
import { useApp } from './provider';
import { Empty, ErrorBox, Loading, Modal } from './ui';

export function DictionaryReview() {
  const { user, t, openAuth } = useApp();
  return (
    <>
      <Link href="/dictionary" className="text-link editor-back">
        <ChevronLeft size={16} />
        {t('Словарь', 'Сөздік')}
      </Link>
      {user?.role === 'reviewer' ? (
        <ReviewQueue key={user.id} />
      ) : (
        <Empty
          icon={<LockKeyhole size={32} />}
          heading={t('Языковая проверка', 'Тілдік тексеру')}
          body={t('Для доступа нужен аккаунт проверяющего.', 'Кіру үшін тексеруші аккаунты қажет.')}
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

function ReviewQueue() {
  const { locale, t, notify, refresh } = useApp();
  const [items, setItems] = useState<SignDraft[] | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<SignDraft | null>(null);
  useEffect(() => {
    let active = true;
    setError('');
    setItems(null);
    api<{ items: SignDraft[] }>('reviewer/drafts')
      .then((result) => {
        if (active) setItems(result.items);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
        if (err instanceof ApiError && [401, 403].includes(err.status)) void refresh();
      });
    return () => {
      active = false;
    };
  }, [reload, refresh]);

  const query = search.trim().toLowerCase();
  const matches = items?.filter((draft) =>
    Object.values(draft.labels).some((label) => label.toLowerCase().includes(query)),
  );
  const otherLocale = locale === 'ru' ? 'kk' : 'ru';
  return (
    <>
      <header className="catalog-banner draft-header">
        <div className="icon-tile lavender">
          <ShieldCheck size={28} />
        </div>
        <div>
          <h1>{t('Языковая проверка', 'Тілдік тексеру')}</h1>
          <p>
            {t(
              'Сверьте жест на видео и описание на двух языках перед публикацией.',
              'Жарияламас бұрын бейнедегі ымды және екі тілдегі сипаттаманы тексеріңіз.',
            )}
          </p>
        </div>
      </header>
      <div className="draft-toolbar">
        <label className="search-input">
          <Search size={20} />
          <span className="sr-only">{t('Поиск по названию', 'Атауы бойынша іздеу')}</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('Поиск по названию', 'Атауы бойынша іздеу')}
          />
        </label>
        {matches && (
          <span className="dictionary-count" role="status">
            {t('Карточек', 'Карточкалар')}: {matches.length}
          </span>
        )}
      </div>
      {error ? (
        <ErrorBox message={error} retry={() => setReload((value) => value + 1)} />
      ) : !matches ? (
        <Loading />
      ) : !matches.length ? (
        <Empty
          icon={query ? <Search size={32} /> : <Check size={32} />}
          heading={
            query ? t('Ничего не найдено', 'Ештеңе табылмады') : t('Очередь пуста', 'Кезек бос')
          }
          body={
            query
              ? t('Попробуйте другое название.', 'Басқа атауды енгізіп көріңіз.')
              : t(
                  'Новые и доработанные черновики появятся здесь.',
                  'Жаңа және түзетілген жобалар осы жерде пайда болады.',
                )
          }
        />
      ) : (
        <ul className="draft-list review-queue">
          {matches.map((draft) => (
            <li key={draft.id}>
              <div className={`icon-tile ${draft.video_url ? 'mint' : 'lavender'}`}>
                {draft.video_url ? <Play size={22} /> : <VideoOff size={22} />}
              </div>
              <div className="draft-name">
                <strong lang={locale}>{draft.labels[locale]}</strong>
                <span lang={otherLocale}>{draft.labels[otherLocale]}</span>
              </div>
              <div className="draft-meta">
                <strong>{draft.sign_language.toUpperCase()}</strong>
                <span>
                  {draft.video_url ? t('Есть видео', 'Бейне бар') : t('Без видео', 'Бейне жоқ')}
                </span>
              </div>
              <div className="draft-actions">
                <button
                  className="button button-small button-outline"
                  onClick={() => setSelected(draft)}
                >
                  {t('Проверить', 'Тексеру')}
                  <span className="sr-only"> · {draft.labels[locale]}</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {selected && (
        <ReviewDialog
          key={selected.id}
          draft={selected}
          close={() => setSelected(null)}
          done={(action) => {
            setSelected(null);
            setItems((current) => current?.filter((item) => item.id !== selected.id) ?? null);
            notify(
              action === 'publish'
                ? t('Карточка опубликована', 'Карточка жарияланды')
                : t('Карточка возвращена редактору', 'Карточка редакторға қайтарылды'),
            );
          }}
          reload={() => setReload((value) => value + 1)}
        />
      )}
    </>
  );
}

function ReviewDialog({
  draft,
  close,
  done,
  reload,
}: {
  draft: SignDraft;
  close: () => void;
  done: (action: 'publish' | 'return') => void;
  reload: () => void;
}) {
  const { locale, t, refresh } = useApp();
  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [returning, setReturning] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState('');
  const noteField = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (returning) noteField.current?.focus();
  }, [returning]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || stale || (returning ? !note.trim() : !videoReady || !confirmed)) return;
    const action = returning ? 'return' : 'publish';
    setBusy(true);
    setError('');
    try {
      await api(`reviewer/drafts/${encodeURIComponent(draft.id)}/decision`, {
        method: 'POST',
        body: json({
          action,
          revision: draft.revision,
          ...(returning ? { note } : { confirmed: true }),
        }),
      });
      done(action);
    } catch (err) {
      setBusy(false);
      if (err instanceof ApiError && err.status === 409) {
        setStale(true);
        reload();
        setError(
          t(
            'Откройте актуальную версию карточки из очереди.',
            'Карточканың соңғы нұсқасын кезектен ашыңыз.',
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
      wide
      className="draft-dialog"
      icon={
        <span className="icon-tile lavender">
          <ShieldCheck size={23} />
        </span>
      }
      title={draft.labels[locale]}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form className="form-stack draft-form review-form" onSubmit={submit}>
        <div className="draft-dialog-body">
          <div className="review-media">
            <div className="review-media-header">
              <h3 className="draft-field-heading">
                <Play size={17} />
                {t('Эталонное видео', 'Үлгі бейне')}
              </h3>
              <span className="pill pale">{draft.sign_language.toUpperCase()}</span>
            </div>
            {draft.video_url && !videoError ? (
              <video
                className="dictionary-video review-video"
                src={draft.video_url}
                controls
                playsInline
                preload="auto"
                onCanPlay={() => setVideoReady(true)}
                onError={() => {
                  setVideoError(true);
                  setVideoReady(false);
                }}
              />
            ) : (
              <div className="notice review-media-empty">
                <VideoOff size={20} />
                <p>
                  {videoError
                    ? t(
                        'Видео не загрузилось. Верните карточку редактору с замечанием.',
                        'Бейне жүктелмеді. Карточканы ескертпемен редакторға қайтарыңыз.',
                      )
                    : t('Для публикации нужно эталонное видео.', 'Жариялау үшін үлгі бейне қажет.')}
                </p>
              </div>
            )}
          </div>
          <div className="draft-languages review-copy">
            {(['ru', 'kk'] as const).map((language) => (
              <fieldset key={language}>
                <legend>
                  {language === 'ru'
                    ? t('На русском', 'Орыс тілінде')
                    : t('На казахском', 'Қазақ тілінде')}
                </legend>
                <div lang={language}>
                  <strong>{draft.labels[language]}</strong>
                  <p>{draft.description[language]}</p>
                </div>
              </fieldset>
            ))}
          </div>
          {returning ? (
            <label className="review-feedback">
              <span className="draft-field-heading">
                <Info size={17} />
                {t('Что нужно доработать?', 'Нені түзету керек?')}
              </span>
              <textarea
                ref={noteField}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                required
                maxLength={1000}
                rows={3}
              />
            </label>
          ) : (
            videoReady && (
              <label className="review-confirm">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(event) => setConfirmed(event.target.checked)}
                />
                <span>
                  {t(
                    'Я проверил(а) жест, подписи и описания на двух языках. Видео разрешено к публикации.',
                    'Екі тілдегі атаулар мен сипаттамаларды және ымды тексердім. Бейнені жариялауға рұқсат бар.',
                  )}
                </span>
              </label>
            )
          )}
        </div>
        {error && <ErrorBox message={error} />}
        <div className="modal-actions">
          <button
            type="button"
            className="button button-outline"
            disabled={busy || stale}
            onClick={() => setReturning(!returning)}
          >
            {returning
              ? t('Назад к проверке', 'Тексеруге оралу')
              : t('На доработку', 'Түзетуге қайтару')}
          </button>
          <button
            className="button button-primary"
            disabled={busy || stale || (returning ? !note.trim() : !videoReady || !confirmed)}
          >
            {returning
              ? t('Отправить замечание', 'Ескертпе жіберу')
              : t('Опубликовать', 'Жариялау')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
