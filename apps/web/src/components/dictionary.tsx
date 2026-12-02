'use client';
import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Search, Hand, ArrowUpRight, VideoOff, Info, FilterX, Play } from './icons';
import { useApp } from './provider';
import { Select } from './select';
import { Modal, Loading, ErrorBox, Empty } from './ui';
import { MovingHighlight } from './moving-highlight';
import { NewIndicator } from './new-indicator';
import { SectionIcon } from './section-icon';
import { api, type Sign, type Track } from '@/lib/api';
export function Dictionary() {
  const { t, locale, track, setTrack, isUnread, markRead, user } = useApp(),
    params = useSearchParams();
  const [query, setQuery] = useState(''),
    [category, setCategory] = useState(params.get('category') || 'all'),
    [kind, setKind] = useState('all'),
    [signs, setSigns] = useState<Sign[]>([]),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(''),
    [selected, setSelected] = useState<Sign | null>(null),
    [retry, setRetry] = useState(0);
  const categories = [
    ['all', t('Все темы', 'Барлық тақырып')],
    ['greetings', t('Приветствия', 'Сәлемдесу')],
    ['introductions', t('Знакомство', 'Танысу')],
    ['daily', t('Каждый день', 'Күн сайын')],
    ['alphabet', t('Алфавит', 'Әліпби')],
  ];
  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    const timer = setTimeout(async () => {
      try {
        const result = await api<{ items: Sign[] }>(
          `signs?${new URLSearchParams({ q: query, category, kind, sign_language: track, locale })}`,
        );
        if (!cancelled) {
          setSigns(result.items);
          setError('');
        }
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setBusy(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, category, kind, track, locale, retry]);
  return (
    <>
      <h1 className="sr-only">{t('Словарь', 'Сөздік')}</h1>
      <div className="catalog-banner">
        <div className="icon-tile lavender">
          <SectionIcon name="dictionary" size={28} />
        </div>
        <div>
          <strong>{t('Словарь растёт вместе с нами', 'Сөздік бізбен бірге өсіп келеді')}</strong>
          <p>
            {t(
              'Эталонные видео появляются в карточках после языковой проверки.',
              'Үлгі бейнелер карточкаларда тілдік тексеруден кейін пайда болады.',
            )}
          </p>
        </div>
        {user?.role === 'editor' ? (
          <Link className="button button-outline editor-entry" href="/dictionary/editor">
            {t('Управление черновиками', 'Жобаларды басқару')} <ArrowUpRight size={16} />
          </Link>
        ) : user?.role === 'reviewer' ? (
          <Link className="button button-outline editor-entry" href="/dictionary/review">
            {t('Языковая проверка', 'Тілдік тексеру')} <ArrowUpRight size={16} />
          </Link>
        ) : (
          <span className="pill">{t('Подготовка контента', 'Мазмұн дайындау')}</span>
        )}
      </div>
      <div className="catalog-filters">
        <label className="search-input">
          <Search size={20} />
          <span className="sr-only">{t('Поиск по словарю', 'Сөздіктен іздеу')}</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            maxLength={100}
            placeholder={t(
              'Найти слово на русском или қазақша...',
              'Орысша немесе қазақша сөз табу...',
            )}
          />
          {query && (
            <button
              aria-label={t('Очистить поиск', 'Іздеуді тазарту')}
              onClick={() => setQuery('')}
            >
              ×
            </button>
          )}
        </label>
        <label>
          <span className="sr-only">{t('Жестовый трек', 'Ым тілі бағыты')}</span>
          <Select value={track} onChange={(value) => setTrack(value as Track)}>
            <option value="rsl">РЖЯ</option>
            <option value="krsl">KRSL</option>
          </Select>
        </label>
        <label>
          <span className="sr-only">{t('Тип карточки', 'Карточка түрі')}</span>
          <Select value={kind} onChange={(value) => setKind(value)}>
            <option value="all">{t('Все типы', 'Барлық түрі')}</option>
            <option value="word">{t('Слова', 'Сөздер')}</option>
            <option value="letter">{t('Буквы', 'Әріптер')}</option>
            <option value="phrase">{t('Фразы', 'Сөйлемдер')}</option>
          </Select>
        </label>
      </div>
      <div className="catalog-results-toolbar">
        <MovingHighlight
          className="filter-chips"
          activeKey={category}
          label={t('Темы словаря', 'Сөздік тақырыптары')}
        >
          {categories.map(([id, label]) => (
            <button
              aria-pressed={category === id}
              data-active={category === id}
              className={category === id ? 'selected' : ''}
              key={id}
              onClick={() => setCategory(id)}
            >
              {label}
            </button>
          ))}
        </MovingHighlight>
        {!busy && !error && (
          <span className="dictionary-count" role="status">
            {t('Карточек', 'Карточкалар')}: {signs.length}
          </span>
        )}
      </div>
      {busy ? (
        <Loading />
      ) : error ? (
        <ErrorBox message={error} retry={() => setRetry((x) => x + 1)} />
      ) : signs.length === 0 ? (
        <Empty
          icon={<Search size={35} />}
          heading={t('Здесь пока тихо', 'Мұнда әзірге тыныш')}
          body={
            track === 'krsl'
              ? t(
                  'Контент KRSL ожидает языковой проверки. Перевод подписей на казахский не меняет жестовый язык.',
                  'KRSL мазмұны тілдік тексеруді күтуде. Атауларды қазақшаға аудару ым тілін өзгертпейді.',
                )
              : t(
                  'По вашему запросу карточек нет. Попробуйте другое слово или тему.',
                  'Сұрауыңыз бойынша карточка жоқ. Басқа сөз не тақырып көріңіз.',
                )
          }
        >
          <button
            className="button button-outline"
            onClick={() => {
              setQuery('');
              setCategory('all');
              setKind('all');
            }}
          >
            <FilterX size={16} />
            {t('Сбросить фильтры', 'Сүзгілерді тазарту')}
          </button>
        </Empty>
      ) : (
        <div className="dictionary-grid">
          {signs.map((s) => (
            <button
              key={s.id}
              className="sign-card"
              onClick={() => {
                setSelected(s);
                markRead(`sign:${s.id}`);
              }}
            >
              <div
                className={`sign-art tone-${s.category === 'greetings' ? 0 : s.category === 'alphabet' ? 1 : s.category === 'daily' ? 2 : 3}`}
              >
                <div className="sign-art-circle" />
                <NewIndicator unread={isUnread(`sign:${s.id}`)} />
                {s.kind === 'letter' ? (
                  <strong>{s.labels[locale]}</strong>
                ) : s.kind === 'phrase' ? (
                  <span className="phrase-lines">
                    <i />
                    <i />
                    <i />
                  </span>
                ) : (
                  <Hand size={54} />
                )}
                <span className="draft-tag">
                  {s.status === 'draft' ? t('Черновик', 'Жоба') : t('Проверено', 'Тексерілген')}
                </span>
              </div>
              <div className="sign-info">
                <div>
                  <h3>{s.labels[locale]}</h3>
                  <p>{s.labels[locale === 'ru' ? 'kk' : 'ru']}</p>
                </div>
                <ArrowUpRight size={20} />
              </div>
              <div className="sign-footer">
                <span>{categories.find((c) => c[0] === s.category)?.[1]}</span>
                <span>
                  {s.status === 'published' && s.video_url ? (
                    <>
                      <Play size={13} />
                      {t('Эталонное видео', 'Үлгі бейне')}
                    </>
                  ) : (
                    <>
                      <VideoOff size={13} />
                      {t('Видео готовится', 'Бейне дайындалуда')}
                    </>
                  )}
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
      {selected && (
        <Modal title={selected.labels[locale]} onClose={() => setSelected(null)}>
          <p className="muted">
            {selected.labels[locale === 'ru' ? 'kk' : 'ru']} -{' '}
            {selected.sign_language.toUpperCase()}
          </p>
          {selected.video_url && selected.status === 'published' ? (
            <video className="dictionary-video" controls playsInline src={selected.video_url} />
          ) : (
            <div className="video-empty">
              <VideoOff size={38} />
              <h3>{t('Эталонное видео готовится', 'Үлгі бейне дайындалуда')}</h3>
              <p>
                {t(
                  'Эта карточка пока не обучает исполнению жеста.',
                  'Бұл карточка әзірге ымды орындауды үйретпейді.',
                )}
              </p>
            </div>
          )}
          <h3>{t('Значение и контекст', 'Мағынасы мен мәнмәтіні')}</h3>
          <p>{selected.description[locale]}</p>
          <div className="notice">
            <Info size={18} />
            <p>
              {t(
                'Жестовый трек и язык подписи - разные настройки. Карточка не подтверждает употребление жеста в вашем регионе.',
                'Ым тілі бағыты мен атау тілі - бөлек баптаулар. Карточка ымның өңіріңізде қолданылатынын растамайды.',
              )}
            </p>
          </div>
          <span className="small-muted">
            {t('Версия словаря', 'Сөздік нұсқасы')}: {selected.version}
          </span>
        </Modal>
      )}
    </>
  );
}
