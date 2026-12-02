'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError, json, type User } from '@/lib/api';
import { BrandMark } from './brand-mark';
import { ChevronLeft, ChevronRight, LogOut, Pencil, Search, ShieldCheck, Trash2 } from './icons';
import { Select } from './select';
import { Empty, ErrorBox, Loading, Modal } from './ui';
import { useApp } from './provider';
import './admin-accounts.css';

type Account = Pick<User, 'id' | 'email' | 'display_name' | 'role'>;
type AccountsPage = { items: Account[]; total: number; page: number; page_size: number };
const roles = {
  learner: ['Ученик', 'Оқушы'],
  editor: ['Редактор', 'Редактор'],
  reviewer: ['Проверяющий', 'Тексеруші'],
  admin: ['Администратор', 'Әкімші'],
} as const;
const roleOptions = Object.keys(roles) as Account['role'][];
export function AdminAccounts({ user }: { user: User }) {
  const { t, refresh, clearPrivateState, notify } = useApp();
  const router = useRouter();
  const [result, setResult] = useState<AccountsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<Account['role'] | ''>('');
  const [page, setPage] = useState(1);
  const [attempt, retry] = useState(0);
  const [error, setError] = useState('');
  const [action, setAction] = useState<{ account: Account; deleting: boolean } | null>(null);
  const [role, setRole] = useState<Account['role']>('learner');
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setError('');
    setLoading(true);
    const params = new URLSearchParams({ q: query.trim(), page: String(page) });
    if (roleFilter) params.set('role', roleFilter);
    const timer = window.setTimeout(async () => {
      try {
        const accounts = await api<AccountsPage>(`admin/accounts?${params}`, {
          signal: controller.signal,
        });
        if (active) setResult(accounts);
      } catch (err) {
        if (active) {
          const e = err as Error;
          setError(e.message);
          if (e instanceof ApiError && [401, 403].includes(e.status)) void refresh();
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [attempt, page, query, refresh, roleFilter]);
  async function logout() {
    setBusy(true);
    try {
      await api('auth/logout', { method: 'POST' });
      clearPrivateState();
      router.replace('/welcome');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function open(account: Account, deleting: boolean) {
    setRole(account.role);
    setDialogError('');
    setAction({ account, deleting });
  }
  async function save() {
    if (!action || busy) return;
    setBusy(true);
    try {
      await api(
        'admin/accounts/' + action.account.id,
        action.deleting ? { method: 'DELETE' } : { method: 'PATCH', body: json({ role }) },
      );
      if (result) setPage(result.page);
      retry((value) => value + 1);
      notify(
        action.deleting
          ? t('Аккаунт удалён', 'Аккаунт жойылды')
          : t('Роль изменена', 'Рөл өзгертілді'),
      );
      setAction(null);
    } catch (e) {
      setDialogError((e as Error).message);
      if (e instanceof ApiError && [401, 403].includes(e.status)) void refresh();
    } finally {
      setBusy(false);
    }
  }
  const label = (r: Account['role']) => t(roles[r][0], roles[r][1]);
  const pages = result ? Math.max(1, Math.ceil(result.total / result.page_size)) : 1;
  const adminLabel = label('admin');
  return (
    <div className="admin-space">
      <header className="admin-bar">
        <div className="brand">
          <BrandMark />
          <span className="brand-wordmark">
            Qolym<span className="brand-period">.</span>
          </span>
        </div>
        <button className="button button-outline button-small" disabled={busy} onClick={logout}>
          <LogOut size={16} />
          {t('Выйти', 'Шығу')}
        </button>
      </header>
      <main className="admin-main">
        <header className="catalog-banner">
          <span className="icon-tile lavender">
            <ShieldCheck size={26} />
          </span>
          <div>
            <h1>{t('Управление аккаунтами', 'Аккаунттарды басқару')}</h1>
            <p>
              {user.display_name === adminLabel
                ? adminLabel
                : `${user.display_name} · ${adminLabel}`}
            </p>
          </div>
        </header>
        <div className="admin-filters">
          <label className="search-input">
            <Search size={18} />
            <input
              type="search"
              aria-label={t('Поиск аккаунта', 'Аккаунт іздеу')}
              placeholder={t('Найти по имени или почте', 'Аты немесе поштасы бойынша іздеу')}
              value={query}
              maxLength={254}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <Select
            label={t('Фильтр по роли', 'Рөл бойынша сүзгі')}
            value={roleFilter}
            onChange={(value) => {
              setRoleFilter(value as Account['role'] | '');
              setPage(1);
            }}
          >
            <option value="">{t('Все роли', 'Барлық рөлдер')}</option>
            {roleOptions.map((option) => (
              <option key={option} value={option}>
                {label(option)}
              </option>
            ))}
          </Select>
        </div>
        {error ? (
          <ErrorBox message={error} retry={() => retry((n) => n + 1)} />
        ) : loading || !result ? (
          <Loading />
        ) : !result.items.length ? (
          <Empty
            icon={<Search />}
            heading={t('Аккаунты не найдены', 'Аккаунт табылмады')}
            body={t(
              'Измените поисковый запрос или выберите другую роль.',
              'Іздеу сұрауын өзгертіңіз немесе басқа рөл таңдаңыз.',
            )}
          />
        ) : (
          <ul className="admin-list">
            {result.items.map((a) => (
              <li key={a.id}>
                <div className="admin-person">
                  <strong>{a.display_name}</strong>
                  <span>{a.email}</span>
                </div>
                <span className="pill pale">{label(a.role)}</span>
                <div className="admin-actions">
                  {a.id === user.id ? (
                    <small>{t('Это вы', 'Бұл сіз')}</small>
                  ) : (
                    <>
                      <button
                        className="icon-button"
                        title={t('Изменить роль', 'Рөлді өзгерту')}
                        aria-label={t('Изменить роль', 'Рөлді өзгерту') + ' · ' + a.email}
                        onClick={() => open(a, false)}
                      >
                        <Pencil size={19} />
                      </button>
                      <button
                        className="icon-button"
                        title={t('Удалить аккаунт', 'Аккаунтты жою')}
                        aria-label={t('Удалить аккаунт', 'Аккаунтты жою') + ' · ' + a.email}
                        onClick={() => open(a, true)}
                      >
                        <Trash2 size={18} />
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {!error && result && pages > 1 && (
          <nav
            className="pagination admin-pagination"
            aria-label={t('Страницы аккаунтов', 'Аккаунттар беттері')}
          >
            <button
              className="button button-outline"
              disabled={loading || result.page === 1}
              onClick={() => setPage(result.page - 1)}
            >
              <ChevronLeft size={17} />
              {t('Назад', 'Артқа')}
            </button>
            <span role="status">
              <span className="sr-only">{t('Страница', 'Бет')} </span>
              {result.page} / {pages}
            </span>
            <button
              className="button button-outline"
              disabled={loading || result.page >= pages}
              onClick={() => setPage(result.page + 1)}
            >
              {t('Далее', 'Келесі')}
              <ChevronRight size={17} />
            </button>
          </nav>
        )}
      </main>
      {action && (
        <Modal
          title={
            action.deleting
              ? t('Удалить аккаунт?', 'Аккаунт жойылсын ба?')
              : t('Изменить роль', 'Рөлді өзгерту')
          }
          onClose={() => {
            if (!busy) setAction(null);
          }}
        >
          <p className="admin-target">
            <strong>{action.account.display_name}</strong>
            <br />
            {action.account.email}
          </p>
          {action.deleting ? (
            <p>
              {t(
                'История и прогресс будут удалены. Карточки, проверенные этим пользователем, вернутся в черновики.',
                'Тарих пен оқу нәтижелері жойылады. Бұл пайдаланушы тексерген карточкалар жобаға қайтарылады.',
              )}
            </p>
          ) : (
            <div className="form-stack">
              <label>
                {t('Роль аккаунта', 'Аккаунт рөлі')}
                <select value={role} onChange={(e) => setRole(e.target.value as Account['role'])}>
                  {roleOptions.map((r) => (
                    <option key={r} value={r}>
                      {label(r)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {dialogError && <ErrorBox message={dialogError} />}
          <div className="modal-actions">
            <button
              className="button button-outline"
              disabled={busy}
              onClick={() => setAction(null)}
            >
              {t('Отмена', 'Бас тарту')}
            </button>
            <button
              className={'button ' + (action.deleting ? 'button-danger' : 'button-primary')}
              disabled={busy || (!action.deleting && role === action.account.role)}
              onClick={save}
            >
              {action.deleting ? t('Удалить', 'Жою') : t('Сохранить', 'Сақтау')}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
