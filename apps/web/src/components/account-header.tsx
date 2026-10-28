'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useApp } from './provider';
import { MovingHighlight } from './moving-highlight';

/** Lives in the shared shell so the tab highlight survives page navigation. */
export function AccountHeader() {
  const { t, user, loading } = useApp();
  const pathname = usePathname();
  if (loading || !user) return null;
  const activeTab = pathname === '/settings' ? 'settings' : 'profile';
  return (
    <>
      <div className="profile-header panel">
        <div className="profile-avatar">{user.display_name.slice(0, 1).toUpperCase()}</div>
        <div>
          <h2>{user.display_name}</h2>
          <p>{user.email}</p>
          <span className="pill pale">{t('Исследователь нового', 'Жаңалықты зерттеуші')}</span>
        </div>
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
          aria-current={activeTab === 'profile' ? 'page' : undefined}
          href="/profile"
        >
          {t('Мой прогресс', 'Менің ілгерілеуім')}
        </Link>
        <Link
          className={activeTab === 'settings' ? 'active' : ''}
          data-active={activeTab === 'settings'}
          aria-current={activeTab === 'settings' ? 'page' : undefined}
          href="/settings"
        >
          {t('Настройки', 'Баптаулар')}
        </Link>
      </MovingHighlight>
    </>
  );
}
