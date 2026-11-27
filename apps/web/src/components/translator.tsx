'use client';
import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import {
  Camera,
  CameraOff,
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
  Info,
  Search,
  Check,
  VideoOff,
  History,
} from './icons';
import { useApp, type TranslationDraft } from './provider';
import { Select } from './select';
import { Modal, ErrorBox } from './ui';
import { MovingHighlight } from './moving-highlight';
import { api, json, type Track, type Locale, type Sign } from '@/lib/api';
import { LiveSigns } from './live-signs';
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
  const [direction, setDirection] = useState<'forward' | 'reverse'>('forward'),
    [inputMode, setInputMode] = useState<'text' | 'camera'>('text');
  const [cameraState, setCameraState] = useState<'off' | 'requesting' | 'on'>('off'),
    [cameraError, setCameraError] = useState(''),
    [facing, setFacing] = useState<'user' | 'environment'>('user'),
    [error, setError] = useState(''),
    [saving, setSaving] = useState(false),
    [present, setPresent] = useState(false),
    [phrase, setPhrase] = useState(''),
    [searching, setSearching] = useState(false),
    [matches, setMatches] = useState<Sign[] | null>(null);
  const video = useRef<HTMLVideoElement>(null),
    handOverlay = useRef<HTMLCanvasElement>(null),
    stream = useRef<MediaStream | null>(null),
    generation = useRef(0),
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
  function stopCamera() {
    previousLetter.current = null;
    generation.current++;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setCameraState('off');
    if (video.current) video.current.srcObject = null;
  }
  useEffect(() => {
    const onHidden = () => {
      if (document.hidden) stopCamera();
    };
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      generation.current++;
      stream.current?.getTracks().forEach((t) => t.stop());
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, []);
  async function startCamera() {
    stopCamera();
    setCameraError('');
    const request = ++generation.current;
    setCameraState('requesting');
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error(
          t(
            'Камера доступна через HTTPS или localhost. Используйте текстовый ввод.',
            'Камера HTTPS немесе localhost арқылы қолжетімді. Мәтіндік енгізуді пайдаланыңыз.',
          ),
        );
      const current = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (generation.current !== request) {
        current.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = current;
      if (video.current) {
        video.current.srcObject = current;
        await video.current.play();
      }
      if (generation.current !== request) {
        current.getTracks().forEach((t) => t.stop());
        return;
      }
      current.getVideoTracks()[0].addEventListener('ended', () => {
        stopCamera();
        setCameraError(
          t(
            'Камера отключена. Можно продолжить текстом.',
            'Камера өшірілді. Мәтінмен жалғастыруға болады.',
          ),
        );
      });
      setCameraState('on');
    } catch (e) {
      if (generation.current !== request) return;
      stopCamera();
      const name = (e as Error).name;
      setCameraError(
        name === 'NotAllowedError'
          ? t(
              'Доступ к камере запрещён. Разрешите его в браузере или используйте текст.',
              'Камераға рұқсат жоқ. Браузерде рұқсат беріңіз немесе мәтінді пайдаланыңыз.',
            )
          : name === 'NotFoundError'
            ? t(
                'Камера не найдена. Подключите её или продолжите текстом.',
                'Камера табылмады. Оны қосыңыз немесе мәтінмен жалғастырыңыз.',
              )
            : (e as Error).message,
      );
    }
  }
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
    const signLanguage = draftSource === 'recognition' ? 'rsl' : track;
    const signature = `${draft.trim()}|${outputLocale}|${signLanguage}|${draftSource}`;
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
          sign_language: signLanguage,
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
                stopCamera();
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
            <Select
              value={track}
              onChange={(value) => {
                setTrack(value as Track);
                setMatches(null);
              }}
            >
              <option value="rsl">{t('РЖЯ · 128 жестов', 'РЖЯ · 128 ым')}</option>
              <option value="krsl">KRSL · {t('готовится', 'дайындалуда')}</option>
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
        {direction === 'forward' ? (
          <MovingHighlight
            className="tab-buttons"
            activeKey={inputMode}
            label={t('Способ ввода', 'Енгізу тәсілі')}
          >
            <button
              className={inputMode === 'text' ? 'active' : ''}
              data-active={inputMode === 'text'}
              aria-pressed={inputMode === 'text'}
              onClick={() => {
                setInputMode('text');
                stopCamera();
              }}
            >
              <Keyboard size={16} />
              {t('Текст', 'Мәтін')}
            </button>
            <button
              className={inputMode === 'camera' ? 'active' : ''}
              data-active={inputMode === 'camera'}
              aria-pressed={inputMode === 'camera'}
              onClick={() => setInputMode('camera')}
            >
              <Camera size={16} />
              {t('Камера', 'Камера')}
            </button>
          </MovingHighlight>
        ) : (
          <span />
        )}

        <Link href="/history" className="text-link">
          <History size={18} />
          {t('История', 'Тарих')}
        </Link>
      </div>
      {direction === 'forward' ? (
        <>
          <div
            className={
              'translator-grid compact-translator ' + (inputMode === 'text' ? 'text-only' : '')
            }
          >
            {inputMode === 'camera' && (
              <section className="panel input-panel">
                <div className="camera-viewport">
                  <video
                    ref={video}
                    autoPlay
                    muted
                    playsInline
                    className={facing === 'user' ? 'mirrored' : ''}
                    aria-label={t('Локальное превью камеры', 'Камераның жергілікті көрінісі')}
                  />
                  {cameraState === 'on' && (
                    <canvas
                      ref={handOverlay}
                      className={facing === 'user' ? 'hand-overlay mirrored' : 'hand-overlay'}
                      aria-hidden="true"
                    />
                  )}
                  {cameraState !== 'on' && (
                    <div className="camera-placeholder">
                      <div className="camera-hand">
                        <Hand size={60} />
                      </div>
                      <h3>{t('Предпросмотр камеры', 'Камера көрінісі')}</h3>
                      <p>
                        {t(
                          'Расположите руки, лицо и плечи в кадре',
                          'Қолдарыңыз, бетіңіз және иығыңыз кадрда болсын',
                        )}
                      </p>
                      <button
                        className="button button-primary"
                        disabled={cameraState === 'requesting'}
                        onClick={() => void startCamera()}
                      >
                        <Camera size={18} />
                        {cameraState === 'requesting'
                          ? t('Ожидаем разрешение…', 'Рұқсат күтілуде…')
                          : t('Включить камеру', 'Камераны қосу')}
                      </button>
                      {cameraState === 'requesting' && (
                        <button className="text-button" onClick={stopCamera}>
                          {t('Отменить', 'Бас тарту')}
                        </button>
                      )}
                    </div>
                  )}
                  {cameraState === 'on' && (
                    <>
                      <div className="camera-frame" />
                      <span className="camera-live">
                        <span />
                        {t('Камера включена', 'Камера қосулы')}
                      </span>
                      <button className="camera-stop button" onClick={stopCamera}>
                        <CameraOff size={17} />
                        {t('Остановить', 'Тоқтату')}
                      </button>
                    </>
                  )}
                </div>
                <div className="camera-controls">
                  <label>
                    {t('Камера', 'Камера')}
                    <Select
                      value={facing}
                      onChange={(value) => {
                        stopCamera();
                        setFacing(value as 'user' | 'environment');
                      }}
                    >
                      <option value="user">{t('Фронтальная', 'Алдыңғы')}</option>
                      <option value="environment">{t('Задняя', 'Артқы')}</option>
                    </Select>
                  </label>
                </div>
                {cameraError && <ErrorBox message={cameraError} />}
                {cameraState === 'on' && (
                  <LiveSigns
                    key={track + outputLocale}
                    video={video}
                    overlay={handOverlay}
                    track={track}
                    locale={outputLocale}
                    onCommit={appendSign}
                  />
                )}
              </section>
            )}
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
                <label htmlFor="message" className="sr-only">
                  {t('Текст для собеседника', 'Әңгімелесушіге арналған мәтін')}
                </label>
                <textarea
                  id="message"
                  value={draft}
                  onChange={(e) => updateDraft(e.target.value)}
                  maxLength={4000}
                  placeholder={t('Напишите сообщение…', 'Хабарлама жазыңыз…')}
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

                <button
                  className="button button-primary full"
                  disabled={!draft.trim()}
                  onClick={() => setPresent(true)}
                >
                  <Maximize2 size={18} />
                  {t('Показать собеседнику', 'Әңгімелесушіге көрсету')}
                </button>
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
                    {saving ? t('Сохраняем…', 'Сақталуда…') : t('Сохранить', 'Сақтау')}
                  </button>
                </div>
                {error && <ErrorBox message={error} />}
                <Link href="/settings" className="history-hint">
                  <ShieldCheck size={16} />
                  {user?.save_history
                    ? t('История включена', 'Тарих қосулы')
                    : t('История выключена', 'Тарих өшірулі')}
                </Link>
              </div>
            </section>
          </div>
        </>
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
                    setInputMode('text');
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
