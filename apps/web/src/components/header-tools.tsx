'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Check, ChevronDown, Flame, X } from './icons';
import { useApp } from './provider';
import { ActivityWeek } from './activity-week';

const languages = {
  ru: { name: 'Русский', flag: '/flags/ru.svg' },
  kk: { name: 'Қазақша', flag: '/flags/kz.svg' },
} as const;

export function HeaderTools() {
  const { t, user, locale, setLocale, progress, loading, offline, openAuth } = useApp();
  const currentLanguage = languages[locale];
  const [open, setOpen] = useState<'language' | 'streak' | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const languageTrigger = useRef<HTMLButtonElement>(null);
  const streakTrigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const streakPlural = new Intl.PluralRules('ru').select(progress.streak);

  function close(restoreFocus = false) {
    if (restoreFocus) (open === 'language' ? languageTrigger : streakTrigger).current?.focus();
    setOpen(null);
  }

  useEffect(() => {
    if (!open) return;
    const content = panel.current;
    (
      content?.querySelector<HTMLButtonElement>('[aria-checked="true"]') ||
      content?.querySelector<HTMLButtonElement>('button')
    )?.focus();
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(null);
    }
    function escape(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(null);
        (open === 'language' ? languageTrigger : streakTrigger).current?.focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  function menuKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const options = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'),
    );
    const index = options.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? options.length - 1
          : (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length;
    options[next]?.focus();
  }

  return (
    <div className="header-tools" ref={root}>
      <div className="header-control">
        <button
          ref={streakTrigger}
          className="streak-small"
          type="button"
          aria-label={t('Серия занятий', 'Оқу сериясы')}
          aria-haspopup="dialog"
          aria-expanded={open === 'streak'}
          aria-controls={`${id}-streak`}
          onClick={() => setOpen(open === 'streak' ? null : 'streak')}
        >
          <Flame size={20} />
          <b>{progress.streak}</b>
        </button>
        {open === 'streak' && (
          <div
            ref={panel}
            id={`${id}-streak`}
            className="header-popover streak-popover"
            role="dialog"
            aria-labelledby={`${id}-streak-title`}
          >
            <div className="popover-heading">
              <h2 id={`${id}-streak-title`}>{t('Ваша серия', 'Сіздің серияңыз')}</h2>
              <button
                className="popover-close"
                aria-label={t('Закрыть', 'Жабу')}
                onClick={() => close(true)}
              >
                <X size={18} />
              </button>
            </div>
            {loading ? (
              <p>{t('Загружаем прогресс...', 'Ілгерілеу жүктелуде...')}</p>
            ) : offline ? (
              <p>
                {t(
                  'Не удалось обновить серию. Попробуйте позже.',
                  'Серияны жаңарту мүмкін болмады. Кейінірек қайталаңыз.',
                )}
              </p>
            ) : !user ? (
              <>
                <div className="streak-emblem">
                  <Flame size={30} />
                </div>
                <p>
                  {t(
                    'Войдите, чтобы сохранять серию занятий и видеть свой прогресс.',
                    'Сабақтар сериясын сақтап, ілгерілеуді көру үшін кіріңіз.',
                  )}
                </p>
                <button
                  className="button button-primary full"
                  onClick={() => {
                    close();
                    openAuth();
                  }}
                >
                  {t('Войти в аккаунт', 'Тіркелгіге кіру')}
                </button>
              </>
            ) : (
              <>
                <div className="streak-summary">
                  <span className="streak-emblem">
                    <Flame size={30} />
                  </span>
                  <div>
                    <strong>{progress.streak}</strong>
                    <span>
                      {t(
                        streakPlural === 'one'
                          ? 'день подряд'
                          : streakPlural === 'few'
                            ? 'дня подряд'
                            : 'дней подряд',
                        'күн қатарынан',
                      )}
                    </span>
                  </div>
                </div>
                <ActivityWeek activeDays={progress.active_days} locale={locale} />
                <p>
                  {progress.today_count > 0
                    ? t(
                        'Сегодня вы уже занимались. Отличный шаг!',
                        'Бүгін сабақ оқыдыңыз. Жақсы қадам!',
                      )
                    : t(
                        'Завершите урок сегодня, чтобы продолжить серию.',
                        'Серияны жалғастыру үшін бүгін сабақты аяқтаңыз.',
                      )}
                </p>
                <Link href="/learn" className="button button-outline full" onClick={() => close()}>
                  {t('К занятиям', 'Сабақтарға')}
                </Link>
              </>
            )}
          </div>
        )}
      </div>
      <div className="header-control">
        <button
          ref={languageTrigger}
          type="button"
          className="language-trigger"
          aria-label={t('Язык интерфейса', 'Интерфейс тілі')}
          aria-haspopup="menu"
          aria-expanded={open === 'language'}
          aria-controls={`${id}-language`}
          onClick={() => setOpen(open === 'language' ? null : 'language')}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setOpen('language');
            }
          }}
        >
          <Image
            className="language-flag"
            src={currentLanguage.flag}
            alt=""
            width={20}
            height={15}
          />
          <span lang={locale}>{currentLanguage.name}</span>
          <ChevronDown size={14} />
        </button>
        {open === 'language' && (
          <div
            ref={panel}
            id={`${id}-language`}
            className="header-popover language-popover"
            role="menu"
            aria-label={t('Язык интерфейса', 'Интерфейс тілі')}
            onKeyDown={menuKeys}
          >
            <p className="popover-label">{t('Язык интерфейса', 'Интерфейс тілі')}</p>
            {(['ru', 'kk'] as const).map((language) => (
              <button
                key={language}
                role="menuitemradio"
                aria-checked={locale === language}
                onClick={() => {
                  setLocale(language);
                  close(true);
                }}
              >
                <Image
                  className="language-flag"
                  src={languages[language].flag}
                  alt=""
                  width={28}
                  height={21}
                />
                <span lang={language}>{languages[language].name}</span>
                {locale === language && <Check size={18} />}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
