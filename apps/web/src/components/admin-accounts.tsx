'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError, json, type User } from '@/lib/api';
import { BrandMark } from './brand-mark';
import { LogOut, Pencil, Search, ShieldCheck, Trash2 } from './icons';
import { Empty, ErrorBox, Loading, Modal } from './ui';
import { useApp } from './provider';
import './admin-accounts.css';

type Account = Pick<User, 'id' | 'email' | 'display_name' | 'role'>;
const roles = {
  learner: ['Ученик', 'Оқушы'],
  editor: ['Редактор', 'Редактор'],
  reviewer: ['Проверяющий', 'Тексеруші'],
  admin: ['Администратор', 'Әкімші'],
} as const;
export function AdminAccounts({ user }: { user: User }) {
  const { t, refresh, clearPrivateState, notify } = useApp();
  const router = useRouter();
  const [items, setItems] = useState<Account[] | null>(null);
  const [query, setQuery] = useState('');
  const [attempt, retry] = useState(0);
  const [error, setError] = useState('');
  const [action, setAction] = useState<{ account: Account; deleting: boolean } | null>(null);
  const [role, setRole] = useState<Account['role']>('learner');
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');
  useEffect(() => {
    let active = true;
    setError('');
    api<{ items: Account[] }>('admin/accounts')
      .then((r) => {
        if (active) setItems(r.items);
      })
      .catch((e) => {
        if (active) {
          setError(e.message);
          if (e instanceof ApiError && [401, 403].includes(e.status)) void refresh();
        }
      });
    return () => {
      active = false;
    };
  }, [attempt, refresh]);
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
      setItems(
        (current) =>
          current &&
          (action.deleting
            ? current.filter((a) => a.id !== action.account.id)
            : current.map((a) => (a.id === action.account.id ? { ...a, role } : a))),
      );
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
  const filtered = items?.filter((a) =>
    (a.display_name + ' ' + a.email).toLowerCase().includes(query.trim().toLowerCase()),
  );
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
              {user.display_name} · {label('admin')}
            </p>
          </div>
        </header>
        <label className="search-input">
          <Search size={18} />
          <input
            aria-label={t('Поиск аккаунта', 'Аккаунт іздеу')}
            placeholder={t('Найти по имени или почте', 'Аты немесе поштасы бойынша іздеу')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {error ? (
          <ErrorBox message={error} retry={() => retry((n) => n + 1)} />
        ) : !filtered ? (
          <Loading />
        ) : !filtered.length ? (
          <Empty
            icon={<Search />}
            heading={t('Аккаунты не найдены', 'Аккаунт табылмады')}
            body={t(
              'Попробуйте другое имя или адрес почты.',
              'Басқа ат немесе пошта мекенжайын енгізіңіз.',
            )}
          />
        ) : (
          <ul className="admin-list">
            {filtered.map((a) => (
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
                  {(Object.keys(roles) as Account['role'][]).map((r) => (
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
