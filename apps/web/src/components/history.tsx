'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  History as HistoryIcon,
  Trash2,
  Pencil,
  ArrowRight,
  ShieldCheck,
  Copy,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { useApp } from './provider';
import { SectionTitle, Modal, Loading, Empty, ErrorBox } from './ui';
import { api, json, type HistoryItem } from '@/lib/api';
export function History() {
  const { t, user, loading, locale, openAuth, notify } = useApp();
  const [items, setItems] = useState<HistoryItem[]>([]),
    [total, setTotal] = useState(0),
    [page, setPage] = useState(1),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [revision, setRevision] = useState(0),
    [edit, setEdit] = useState<HistoryItem | null>(null),
    [text, setText] = useState(''),
    [deleting, setDeleting] = useState<HistoryItem | 'all' | null>(null),
    [mutating, setMutating] = useState(false),
    [actionError, setActionError] = useState('');
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setBusy(true);
    api<{ items: HistoryItem[]; total: number }>(`translation-results?page=${page}`)
      .then((r) => {
        if (!cancelled) {
          setItems(r.items);
          setTotal(r.total);
          setError('');
          if (!r.items.length && page > 1) setPage((p) => p - 1);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setBusy(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, page, revision]);
  async function mutate(kind: 'edit' | 'delete') {
    setMutating(true);
    setActionError('');
    try {
      if (kind === 'edit' && edit)
        await api(`translation-results/${edit.id}`, {
          method: 'PATCH',
          body: json({ final_text: text }),
        });
      else if (deleting)
        await api(`translation-results${deleting === 'all' ? '' : `/${deleting.id}`}`, {
          method: 'DELETE',
        });
      setEdit(null);
      setDeleting(null);
      setRevision((v) => v + 1);
      notify(t('Готово', 'Дайын'));
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setMutating(false);
    }
  }
  if (loading) return <Loading />;
  return (
    <>
      <Link className="text-link history-back" href="/translate">
        <ChevronLeft size={18} />
        {t('К переводчику', 'Аудармашыға оралу')}
      </Link>
      <SectionTitle
        eyebrow={t('ТОЛЬКО ТО, ЧТО ВЫ РЕШИЛИ СОХРАНИТЬ', 'ТЕК ӨЗІҢІЗ САҚТАУҒА ШЕШКЕНІҢІЗ')}
        title={t('История общения', 'Қарым-қатынас тарихы')}
        subtitle={t(
          'Возвращайтесь к важному. Изменяйте и удаляйте в любой момент.',
          'Маңыздыға қайта оралыңыз. Кез келген уақытта өзгертіп, жойыңыз.',
        )}
      >
        <Link className="button button-outline" href="/settings">
          <ShieldCheck size={17} />
          {t('Настройки истории', 'Тарих баптаулары')}
        </Link>
      </SectionTitle>
      {!user ? (
        <Empty
          icon={<HistoryIcon size={36} />}
          heading={t(
            'История начинается с вашего согласия',
            'Тарих сіздің келісіміңізден басталады',
          )}
          body={t(
            'Войдите, чтобы включить историю и сохранять нужные сообщения. Без аккаунта можно продолжать общаться.',
            'Тарихты қосып, қажетті хабарламаларды сақтау үшін кіріңіз. Тіркелгісіз де сөйлесе беруге болады.',
          )}
        >
          <button onClick={openAuth} className="button button-primary">
            {t('Войти в аккаунт', 'Тіркелгіге кіру')}
            <ArrowRight size={17} />
          </button>
        </Empty>
      ) : (
        <>
          {!user.save_history && (
            <div className="notice">
              <ShieldCheck size={21} />
              <p>
                {t(
                  'Сохранение новых сообщений выключено. Ранее сохранённые сообщения доступны до удаления.',
                  'Жаңа хабарламаларды сақтау өшірулі. Бұрын сақталған хабарламалар жойылғанша қолжетімді.',
                )}
              </p>
            </div>
          )}
          {busy ? (
            <Loading />
          ) : error ? (
            <ErrorBox message={error} retry={() => setRevision((r) => r + 1)} />
          ) : items.length === 0 ? (
            <Empty
              icon={<HistoryIcon size={36} />}
              heading={t('Пока чистый лист', 'Әзірге таза парақ')}
              body={t(
                'Сохранённые вами сообщения появятся здесь. Черновики не добавляются автоматически.',
                'Сіз сақтаған хабарламалар осында пайда болады. Жобалар автоматты түрде қосылмайды.',
              )}
            >
              <Link className="button button-primary" href="/translate">
                {t('Начать разговор', 'Әңгіме бастау')}
                <ArrowRight size={17} />
              </Link>
            </Empty>
          ) : (
            <>
              <div className="section-heading history-heading">
                <span>
                  {total} {t('сообщений', 'хабарлама')}
                </span>
                <button
                  className="text-button danger-text"
                  onClick={() => {
                    setDeleting('all');
                    setActionError('');
                  }}
                >
                  <Trash2 size={16} />
                  {t('Удалить всю историю', 'Бүкіл тарихты жою')}
                </button>
              </div>
              <div className="history-list">
                {items.map((item) => (
                  <article key={item.id} className="panel history-item">
                    <div className="history-meta">
                      <span>
                        {new Intl.DateTimeFormat(locale === 'ru' ? 'ru-RU' : 'kk-KZ', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        }).format(new Date(item.created_at))}
                      </span>
                      <span className="pill pale">
                        {t('Ручной ввод', 'Қолмен енгізу')} · {item.output_locale.toUpperCase()}
                      </span>
                    </div>
                    <p>{item.final_text}</p>
                    <div className="history-actions">
                      <button
                        className="text-button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(item.final_text);
                            notify(t('Скопировано', 'Көшірілді'));
                          } catch {
                            notify(
                              t('Не удалось скопировать текст', 'Мәтінді көшіру мүмкін болмады'),
                            );
                          }
                        }}
                      >
                        <Copy size={15} />
                        {t('Копировать', 'Көшіру')}
                      </button>
                      <button
                        className="text-button"
                        disabled={!user.save_history}
                        onClick={() => {
                          setEdit(item);
                          setText(item.final_text);
                          setActionError('');
                        }}
                      >
                        <Pencil size={15} />
                        {t('Изменить', 'Өзгерту')}
                      </button>
                      <button
                        className="text-button danger-text"
                        onClick={() => {
                          setDeleting(item);
                          setActionError('');
                        }}
                      >
                        <Trash2 size={15} />
                        {t('Удалить', 'Жою')}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
              {total > 20 && (
                <div className="pagination">
                  <button
                    className="button button-outline"
                    disabled={page === 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    <ChevronLeft size={17} />
                    {t('Назад', 'Артқа')}
                  </button>
                  <span>
                    {page} / {Math.ceil(total / 20)}
                  </span>
                  <button
                    className="button button-outline"
                    disabled={page * 20 >= total}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    {t('Далее', 'Келесі')}
                    <ChevronRight size={17} />
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
      {edit && (
        <Modal
          title={t('Изменить сообщение', 'Хабарламаны өзгерту')}
          onClose={() => {
            if (!mutating) setEdit(null);
          }}
        >
          <form
            className="form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              void mutate('edit');
            }}
          >
            <label>
              {t('Текст сообщения', 'Хабарлама мәтіні')}
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                required
                maxLength={4000}
              />
            </label>
            {actionError && <ErrorBox message={actionError} />}
            <button className="button button-primary" disabled={mutating || !text.trim()}>
              {t('Сохранить изменения', 'Өзгерістерді сақтау')}
            </button>
          </form>
        </Modal>
      )}
      {deleting && (
        <Modal
          title={
            deleting === 'all'
              ? t('Удалить всю историю?', 'Бүкіл тарих жойылсын ба?')
              : t('Удалить сообщение?', 'Хабарлама жойылсын ба?')
          }
          onClose={() => {
            if (!mutating) setDeleting(null);
          }}
        >
          <p>
            {t(
              'Сообщения и связанные исправления будут удалены без возможности восстановления.',
              'Хабарламалар мен байланысты түзетулер қалпына келтіру мүмкіндігінсіз жойылады.',
            )}
          </p>
          {actionError && <ErrorBox message={actionError} />}
          <div className="modal-actions">
            <button
              className="button button-outline"
              disabled={mutating}
              onClick={() => setDeleting(null)}
            >
              {t('Оставить', 'Қалдыру')}
            </button>
            <button
              className="button button-danger"
              disabled={mutating}
              onClick={() => void mutate('delete')}
            >
              {t('Удалить', 'Жою')}
            </button>
          </div>
        </Modal>
      )}
    </>
  );
}
