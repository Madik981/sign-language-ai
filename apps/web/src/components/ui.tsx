'use client';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X, ArrowRight, Hand, MessageCircle, Text } from './icons';
import Link from 'next/link';
import { useApp } from './provider';
export function Modal({
  title,
  onClose,
  children,
  wide = false,
  className = '',
  icon,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
  className?: string;
  icon?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const backdropPress = useRef(false);
  const titleId = useId();
  const { t } = useApp();
  useEffect(() => {
    const dialog = ref.current;
    const active = document.activeElement;
    dialog?.showModal();
    return () => {
      dialog?.close();
      if (active instanceof HTMLElement) active.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className={`modal ${wide ? 'wide' : ''} ${className}`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        backdropPress.current =
          e.target === e.currentTarget &&
          (e.clientX < rect.left ||
            e.clientX > rect.right ||
            e.clientY < rect.top ||
            e.clientY > rect.bottom);
      }}
      onPointerCancel={() => {
        backdropPress.current = false;
      }}
      onClick={(e) => {
        const rect = e.currentTarget.getBoundingClientRect();
        const outside =
          e.clientX < rect.left ||
          e.clientX > rect.right ||
          e.clientY < rect.top ||
          e.clientY > rect.bottom;
        if (backdropPress.current && e.target === e.currentTarget && outside) onClose();
        backdropPress.current = false;
      }}
    >
      <div className="modal-top">
        {icon}
        <h2 id={titleId}>{title}</h2>
        <button
          type="button"
          className="icon-button"
          onClick={onClose}
          aria-label={t('Закрыть', 'Жабу')}
        >
          <X size={22} />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function Empty({
  icon,
  heading,
  body,
  children,
}: {
  icon: ReactNode;
  heading: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <h2>{heading}</h2>
      <p>{body}</p>
      {children}
    </div>
  );
}
export function Loading() {
  const { t } = useApp();
  return (
    <div className="loading" role="status">
      <span className="spinner" />
      {t('Загружаем ваше пространство...', 'Кеңістігіңіз жүктелуде...')}
    </div>
  );
}
export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  const { t } = useApp();
  return (
    <div className="error-box" role="alert">
      {message}
      {retry && (
        <button className="text-button" onClick={retry}>
          {t('Повторить', 'Қайталау')}
        </button>
      )}
    </div>
  );
}
export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="text-link">
      {children}
      <ArrowRight size={16} />
    </Link>
  );
}
export function HandsArt() {
  return (
    <svg viewBox="0 0 420 300" className="hands-art" aria-hidden="true">
      <rect x="64" y="32" width="178" height="202" rx="24" fill="#f6f1ff" />
      <Hand x={101} y={64} size={104} color="#6d35dc" />
      <path d="M106 199h94" stroke="#d4c6ee" strokeWidth="3" strokeLinecap="round" />
      <rect x="210" y="121" width="146" height="112" rx="20" fill="#ffede3" />
      <MessageCircle x={245} y={139} size={76} color="#aa4c28" />
    </svg>
  );
}
export function MiniArt({ variant = 0 }: { variant?: number }) {
  return (
    <div className={`mini-art art-${variant}`} aria-hidden="true">
      {variant === 0 ? (
        <Hand size={44} />
      ) : variant === 1 ? (
        <Text size={44} />
      ) : (
        <MessageCircle size={44} />
      )}
    </div>
  );
}
