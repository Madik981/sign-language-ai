'use client';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X, ArrowRight, Hand, Sparkles } from 'lucide-react';
import Link from 'next/link';
import { useApp } from './provider';
export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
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
      className={`modal ${wide ? 'wide' : ''}`}
      onCancel={onClose}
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
        <h2 id={titleId}>{title}</h2>
        <button className="icon-button" onClick={onClose} aria-label={t('Закрыть', 'Жабу')}>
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
      {t('Загружаем ваше пространство…', 'Кеңістігіңіз жүктелуде…')}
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
      <circle cx="220" cy="146" r="112" fill="#9670ed" />
      <circle cx="220" cy="146" r="135" stroke="#c6aaff" fill="none" strokeDasharray="3 10" />
      <path
        d="M77 206C18 121 93 16 196 34M295 265c81-20 109-95 75-146"
        fill="none"
        stroke="#ffe477"
        strokeWidth="2"
      />
      <g transform="translate(115 35) rotate(-18 80 130)">
        <path
          d="M54 245V177L32 139c-15-23-1-35 12-19l18 24V67c0-18 22-19 22 0v47-69c0-19 22-19 22 0v69-63c0-18 22-18 22 0v68-45c0-17 22-17 22 0v91c0 25-10 39-15 53v27"
          fill="#edc3a2"
          stroke="#163f35"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M67 157c24-8 49 0 54 24M84 96v31m22-31v31m22-31v31"
          fill="none"
          stroke="#c79575"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path d="M45 216h98v69H45z" fill="#ff8659" stroke="#163f35" strokeWidth="4" />
        <path d="M62 222v58m13-58v58m51-58v58" stroke="#c6785b" strokeWidth="2" />
      </g>
      <g transform="translate(224 94) rotate(23 80 100)">
        <path
          d="M58 210v-52l-27-37c-12-19 1-30 14-16l18 20V55c0-17 20-17 20 0v46-64c0-18 21-18 21 0v65-58c0-17 20-17 20 0v61-42c0-17 20-17 20 0v82c0 22-8 36-15 47v18"
          fill="#f8dfb9"
          stroke="#163f35"
          strokeWidth="4"
          strokeLinejoin="round"
        />
        <path
          d="M72 142c20-6 38 1 44 18m-33-72v26m21-26v26m20-26v26"
          stroke="#d7b58a"
          fill="none"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path d="M49 190h90v67H49z" fill="#55d9c2" stroke="#163f35" strokeWidth="4" />
        <path d="M60 195v60m12-60v60m53-60v60" stroke="#14a992" strokeWidth="2" />
      </g>
      <path d="m318 38 5 14 15 5-15 5-5 14-5-14-15-5 15-5z" fill="#e9cd7c" />
      <path d="m78 81 4 10 11 4-11 4-4 11-4-11-10-4 10-4z" fill="#e9cd7c" />
      <circle cx="353" cy="100" r="5" fill="#edaa87" />
      <circle cx="89" cy="260" r="5" fill="#edaa87" />
    </svg>
  );
}
export function MiniArt({ variant = 0, accent = true }: { variant?: number; accent?: boolean }) {
  return (
    <div className={`mini-art art-${variant}`} aria-hidden="true">
      <span className="art-orbit" />
      {variant === 0 ? (
        <Hand strokeWidth={1.6} size={46} />
      ) : variant === 1 ? (
        <span className="letters-art">
          А<span>Б</span>
        </span>
      ) : (
        <Sparkles strokeWidth={1.5} size={44} />
      )}
      {accent && <span className="art-dot" />}
    </div>
  );
}
