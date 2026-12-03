'use client';
import { useState, useRef } from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  ScanLine,
  ArrowRightLeft,
  Keyboard,
  Copy,
  Save,
  Undo2,
  Trash2,
  Maximize2,
  Hand,
  Search,
  Check,
  VideoOff,
  History,
} from './icons';
import { useApp, type TranslationDraft } from './provider';
import { Select } from './select';
import { Modal, ErrorBox } from './ui';
import { MovingHighlight } from './moving-highlight';
import { api, json, type Locale, type Track, type Sign } from '@/lib/api';
import { LiveSigns } from './live-signs';
import { CameraViewport } from './camera-viewport';
import { useCamera } from './use-camera';
import type { RecognitionToken } from '@/lib/recognition';

export function Translator() {
  const {
    t,
    user,
    outputLocale,
    setOutputLocale,
    track,
    setTrack,
    draft,
    setDraft,
    draftSource,
    openAuth,
    notify,
  } = useApp();
  const [direction, setDirection] = useState<'forward' | 'reverse'>('forward');
  const [error, setError] = useState(''),
    [saving, setSaving] = useState(false),
    [present, setPresent] = useState(false),
    [phrase, setPhrase] = useState(''),
    [searching, setSearching] = useState(false),
    [matches, setMatches] = useState<Sign[] | null>(null);
  const handOverlay = useRef<HTMLCanvasElement>(null),
    sound = useRef<AudioContext | null>(null),
    undo = useRef<Record<Locale, TranslationDraft[]>>({ kk: [], ru: [] }),
    saveKey = useRef<{ text: string; id: string } | null>(null);
  const previousLetter = useRef<{ locale: Locale; text: string } | null>(null);
  const undoHistory = undo.current[outputLocale];
  function rememberDraft() {
    undo.current[outputLocale] = [
      ...undo.current[outputLocale].slice(-29),
      { text: draft, source: draftSource },
    ];
  }
  function appendSign(token: RecognitionToken) {
    const joinLetters =
      token.kind === 'letter' &&
      previousLetter.current?.locale === outputLocale &&
      previousLetter.current.text === draft;
    const space = draft && !/\s$/.test(draft) && !joinLetters ? ' ' : '';
    const next = draft + space + token.text;
    if (next.length > 4000) {
      setError(t('Сообщение заполнено.', 'Хабарлама толды.'));
      return false;
    }
    rememberDraft();
    previousLetter.current = token.kind === 'letter' ? { locale: outputLocale, text: next } : null;
    setDraft(next, 'recognition');
    return true;
  }
  const camera = useCamera({
    onRelease() {
      previousLetter.current = null;
      if (sound.current) void sound.current.close().catch(() => {});
      sound.current = null;
    },
    onRequest() {
      // Unlock speech playback while the camera button still has user activation.
      if (typeof AudioContext !== 'undefined') {
        sound.current = new AudioContext();
        void sound.current.resume().catch(() => {});
      }
    },
  });
  const cameraErrors = {
    insecure: t(
      'Камера доступна через HTTPS или localhost. Используйте текстовый ввод.',
      'Камера HTTPS немесе localhost арқылы қолжетімді. Мәтіндік енгізуді пайдаланыңыз.',
    ),
    disconnected: t(
      'Камера отключена. Можно продолжить текстом.',
      'Камера өшірілді. Мәтінмен жалғастыруға болады.',
    ),
    denied: t(
      'Доступ к камере запрещён. Разрешите его в браузере или используйте текст.',
      'Камераға рұқсат жоқ. Браузерде рұқсат беріңіз немесе мәтінді пайдаланыңыз.',
    ),
    switch: t(
      'Не удалось переключить камеру. Попробуйте включить её снова.',
      'Камераны ауыстыру мүмкін болмады. Оны қайта қосып көріңіз.',
    ),
    missing: t(
      'Камера не найдена. Подключите её или продолжите текстом.',
      'Камера табылмады. Оны қосыңыз немесе мәтінмен жалғастырыңыз.',
    ),
    other: camera.error?.message,
  };

  function updateDraft(value: string) {
    rememberDraft();
    previousLetter.current = null;
    setDraft(value);
    setError('');
  }
  async function save() {
    if (!user) {
      openAuth();
      return;
    }
    if (!user.save_history) {
      setError(
        t(
          'Включите добровольную историю в настройках профиля.',
          'Профиль баптауларында ерікті тарихты қосыңыз.',
        ),
      );
      return;
    }
    setSaving(true);
    setError('');
    const signature = `${draft.trim()}|${outputLocale}|${track}|${draftSource}`;
    if (saveKey.current?.text !== signature)
      saveKey.current = { text: signature, id: crypto.randomUUID() };
    try {
      await api('translation-results', {
        method: 'POST',
        body: json({
          client_id: saveKey.current.id,
          final_text: draft.trim(),
          source: draftSource,
          output_locale: outputLocale,
          sign_language: track,
        }),
      });
      notify(t('Сообщение сохранено в истории', 'Хабарлама тарихта сақталды'));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  async function searchPhrase() {
    setSearching(true);
    setError('');
    try {
      const result = await api<{ items: Sign[] }>('phrasebook/search', {
        method: 'POST',
        body: json({ text: phrase, locale: outputLocale, sign_language: track }),
      });
      setMatches(result.items);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSearching(false);
    }
  }
  return (
    <>
      <h1 className="sr-only">{t('Переводчик', 'Аудармашы')}</h1>
      <div className="translator-toolbar">
        <MovingHighlight
          className="segmented"
          activeKey={direction}
          label={t('Направление перевода', 'Аударма бағыты')}
        >
          {(['forward', 'reverse'] as const).map((d) => (
            <button
              key={d}
              className={direction === d ? 'selected' : ''}
              data-active={direction === d}
              aria-pressed={direction === d}
              onClick={() => {
                setDirection(d);
                camera.stop();
                setError('');
              }}
            >
              {d === 'forward' ? <ScanLine size={17} /> : <BookIcon />}
              {d === 'forward'
                ? t('Жесты → текст', 'Ым → мәтін')
                : t('Текст → жесты', 'Мәтін → ым')}
            </button>
          ))}
        </MovingHighlight>
        <div className="track-select">
          <label>
            {t('Жестовый трек', 'Ым тілі бағыты')}
            <Select value={track} onChange={(value) => setTrack(value as Track)}>
              <option value={track}>RSL/KRSL</option>
            </Select>
          </label>
          <ArrowRightLeft size={18} />
          <label>
            {t('Язык текста', 'Мәтін тілі')}
            <Select
              value={outputLocale}
              onChange={(value) => {
                previousLetter.current = null;
                setOutputLocale(value as Locale);
                setMatches(null);
              }}
            >
              <option value="ru">Русский</option>
              <option value="kk">Қазақша</option>
            </Select>
          </label>
        </div>
      </div>
      <div className="translator-page-actions">
        <Link href="/history" className="text-link">
          <History size={18} />
          {t('История', 'Тарих')}
        </Link>
      </div>
      {direction === 'forward' ? (
        <div className="translator-grid">
          <section className="panel input-panel">
            <CameraViewport
              camera={camera}
              overlay={handOverlay}
              title={t('Распознавание жестов', 'Ымдарды тану')}
              description={t(
                'Кадры с камеры отправляются на сервер Qolym для распознавания без записи.',
                'Ымдарды тану үшін камера кадрлары Qolym серверіне жіберіледі және сақталмайды.',
              )}
              error={camera.error ? cameraErrors[camera.error.reason] : undefined}
              onStart={() => void camera.start()}
              onStop={camera.stop}
              onSwitch={() => void camera.switchCamera()}
            >
              <LiveSigns
                key={`${track}:${outputLocale}`}
                video={camera.video}
                overlay={handOverlay}
                sound={sound}
                track={track}
                locale={outputLocale}
                onCommit={appendSign}
              />
            </CameraViewport>
          </section>
          <section className="panel output-panel">
            <div className="panel-header">
              <h2>{t('Ваше сообщение', 'Хабарламаңыз')}</h2>
              <span className="pill pale">
                <Keyboard size={13} />
                {draftSource === 'recognition'
                  ? t('Распознано', 'Ымнан танылды')
                  : t('Ручной ввод', 'Қолмен енгізу')}
              </span>
            </div>
            <div className="output-body">
              <div className="output-editor">
                <label htmlFor="message" className="sr-only">
                  {t('Текст для собеседника', 'Әңгімелесушіге арналған мәтін')}
                </label>
                <textarea
                  id="message"
                  value={draft}
                  onChange={(e) => updateDraft(e.target.value)}
                  maxLength={4000}
                  placeholder={t('Напишите сообщение...', 'Хабарлама жазыңыз...')}
                />
                <div className="textarea-footer">
                  <span>{draft.length}/4000</span>
                  <div>
                    <button
                      className="icon-button"
                      disabled={!undoHistory.length}
                      onClick={() => {
                        const previous = undoHistory.pop();
                        previousLetter.current = null;
                        if (previous) setDraft(previous.text, previous.source);
                      }}
                      aria-label={t('Отменить изменение', 'Өзгерісті болдырмау')}
                    >
                      <Undo2 size={17} />
                    </button>
                    <button
                      className="icon-button"
                      disabled={!draft}
                      onClick={() => updateDraft('')}
                      aria-label={t('Очистить сообщение', 'Хабарламаны тазарту')}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                </div>
              </div>

              <button
                className="button button-primary full"
                disabled={!draft.trim()}
                onClick={() => setPresent(true)}
              >
                <Maximize2 size={18} />
                {t('Показать собеседнику', 'Әңгімелесушіге көрсету')}
              </button>
              {error && <ErrorBox message={error} />}
              <div className="output-footer">
                <div className="output-actions">
                  <button
                    className="button button-outline"
                    disabled={!draft.trim()}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(draft);
                        notify(t('Скопировано', 'Көшірілді'));
                      } catch {
                        notify(
                          t(
                            'Не удалось скопировать. Выделите текст вручную.',
                            'Көшіру мүмкін болмады. Мәтінді қолмен таңдаңыз.',
                          ),
                        );
                      }
                    }}
                  >
                    <Copy size={16} />
                    {t('Копировать', 'Көшіру')}
                  </button>
                  <button
                    className="button button-outline"
                    disabled={!draft.trim() || saving}
                    onClick={() => void save()}
                  >
                    <Save size={16} />
                    {saving ? t('Сохраняем...', 'Сақталуда...') : t('Сохранить', 'Сақтау')}
                  </button>
                </div>
                <Link href="/settings" className="history-hint">
                  <ShieldCheck size={16} />
                  {user?.save_history
                    ? t('История включена', 'Тарих қосулы')
                    : t('История выключена', 'Тарих өшірулі')}
                </Link>
              </div>
            </div>
          </section>
        </div>
      ) : (
        <section className="panel reverse-panel">
          <div className="large-icon">
            <Search size={32} />
          </div>
          <h2>{t('Поиск жестов', 'Ымдарды іздеу')}</h2>
          <p>{t('Перевод в жесты готовится.', 'Ым тіліне аудару дайындалуда.')}</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void searchPhrase();
            }}
            className="search-form"
          >
            <input
              aria-label={t('Текст фразы', 'Сөйлем мәтіні')}
              value={phrase}
              onChange={(e) => {
                setPhrase(e.target.value);
                setMatches(null);
              }}
              maxLength={200}
              placeholder={t('Например: Мне нужна помощь', 'Мысалы: Маған көмек керек')}
              required
            />
            <button className="button button-primary" disabled={searching || !phrase.trim()}>
              <Search size={18} />
              {t('Найти', 'Табу')}
            </button>
          </form>
          {error && <ErrorBox message={error} />}{' '}
          {matches && matches.length === 0 && (
            <div className="notice">
              <VideoOff size={24} />
              <div>
                <strong>{t('Проверенного видео пока нет', 'Тексерілген бейне әзірге жоқ')}</strong>
                <p>
                  {t(
                    'Эта фраза пока не покрыта разговорником. Можно показать собеседнику текст.',
                    'Бұл сөйлем әзірге тілашарда жоқ. Әңгімелесушіге мәтінді көрсетуге болады.',
                  )}
                </p>
                <button
                  className="text-button"
                  onClick={() => {
                    setDraft(phrase);
                    setDirection('forward');
                  }}
                >
                  {t('Перейти к тексту', 'Мәтінге өту')}
                </button>
              </div>
            </div>
          )}
          {matches?.map((s) => (
            <div key={s.id}>
              <h3>{s.labels[outputLocale]}</h3>
              {s.video_url && <video src={s.video_url} controls playsInline />}
            </div>
          ))}
          <Link href="/dictionary" className="text-link">
            {t('Посмотреть словарь', 'Сөздікті қарау')}
            <BookIcon />
          </Link>
        </section>
      )}
      {present && (
        <Modal
          title={t('Сообщение для вас', 'Сізге хабарлама')}
          onClose={() => setPresent(false)}
          wide
        >
          <div className="presentation-text">{draft}</div>
          <p className="privacy-note">
            <Check size={16} />
            {t('Написано собеседником', 'Әңгімелесуші жазған')}
          </p>
        </Modal>
      )}
    </>
  );
}
function BookIcon() {
  return <Hand size={17} />;
}
