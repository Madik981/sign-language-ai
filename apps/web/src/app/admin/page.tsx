'use client';
import { useApp } from '@/components/provider';
import { Empty } from '@/components/ui';
import { ShieldCheck } from '@/components/icons';

export default function Page() {
  const { t, user, openAuth } = useApp();
  return (
    <Empty
      icon={<ShieldCheck size={32} />}
      heading={t('Управление аккаунтами', 'Аккаунттарды басқару')}
      body={t('Для доступа нужен аккаунт администратора.', 'Кіру үшін әкімші аккаунты қажет.')}
    >
      {!user && (
        <button className="button button-primary" onClick={openAuth}>
          {t('Войти', 'Кіру')}
        </button>
      )}
    </Empty>
  );
}
