'use client';
import { useApp } from './provider';

export function NewIndicator({ unread }: { unread: boolean }) {
  const { t } = useApp();
  return (
    <span className="new-indicator" data-unread={unread} aria-hidden={!unread}>
      <span className="sr-only">{t('Новое', 'Жаңа')}</span>
    </span>
  );
}
