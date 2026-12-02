'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import {
  api,
  ApiError,
  json,
  type LessonPractice,
  type LessonResult,
  type Localized,
} from '@/lib/api';
import { ArrowRight, BookOpen, Check, Clock3, Hand, RotateCcw } from './icons';
import { LessonActionBar, LessonExit, LessonFinish, LessonSessionHeader } from './lesson-session';
import { CameraViewport } from './camera-viewport';
import { useApp } from './provider';
import { ErrorBox } from './ui';
import { useCamera } from './use-camera';
import { useCameraLandmarks, type HandLandmarks } from './use-camera-landmarks';
import { useLessonSounds } from './use-lesson-sounds';

type Recognition =
  { status: 'different'; labels: Localized } | { status: 'matched'; result?: LessonResult };
type RecognitionStage = 'idle' | 'connecting' | 'listening' | 'grading';
type RecognitionError = 'service' | 'connection' | 'expired';
type GestureAttempt = { version: string; client_id: string; step: number; ticket: string };
const autoRetrySeconds = 3;

function watchGesture(
  video: HTMLVideoElement,
  ticket: string,
  signal: AbortSignal,
  onReady: () => void,
  onFrame: (hands: HandLandmarks, width: number, height: number, capturedAt: number) => void,
) {
  signal.throwIfAborted();
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Canvas not available');
  const url = new URL('/ml-stream', window.location.href);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';

  return new Promise<void>((resolve, reject) => {
    const socket = new WebSocket(url);
    let settled = false;
    let nextFrame: ReturnType<typeof setTimeout>;
    let sentAt = 0;
    let capturedAt = 0;
    let reply = setTimeout(disconnected, 10000);

    function finish(error?: unknown) {
      if (settled) return;
      settled = true;
      clearTimeout(nextFrame);
      clearTimeout(reply);
      signal.removeEventListener('abort', abort);
      socket.close();
      if (error) reject(error);
      else resolve();
    }
    function abort() {
      finish(signal.reason);
    }
    function disconnected() {
      finish(new Error('Recognition connection closed'));
    }
    function capture() {
      if (settled || socket.readyState !== WebSocket.OPEN) return;
      if (!video.videoWidth || !video.videoHeight) return disconnected();
      const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
      const width = Math.round(video.videoWidth * scale);
      const height = Math.round(video.videoHeight * scale);
      if (width !== canvas.width) canvas.width = width;
      if (height !== canvas.height) canvas.height = height;
      capturedAt = performance.now();
      context!.drawImage(video, 0, 0, width, height);
      canvas.toBlob(
        (frame) => {
          if (settled || socket.readyState !== WebSocket.OPEN) return;
          if (!frame) return disconnected();
          sentAt = performance.now();
          socket.send(frame);
          reply = setTimeout(disconnected, 10000);
        },
        'image/jpeg',
        0.72,
      );
    }

    signal.addEventListener('abort', abort, { once: true });
    socket.onopen = () => socket.send(JSON.stringify({ ticket }));
    socket.onerror = disconnected;
    socket.onclose = disconnected;
    socket.onmessage = ({ data }) => {
      if (settled) return;
      clearTimeout(reply);
      try {
        const { type, hands } = JSON.parse(data);
        if (type === 'gesture_detected') return finish();
        if (type === 'ready') onReady();
        else if (type !== 'frame') return disconnected();
        if (Array.isArray(hands)) onFrame(hands, canvas.width, canvas.height, capturedAt);
        // Wait for the previous reply before sending a new frame.
        nextFrame = setTimeout(capture, Math.max(0, 1000 / 15 - (performance.now() - sentAt)));
      } catch {
        disconnected();
      }
    };
  });
}

export function GestureLesson({
  id,
  title,
  version,
  practice,
}: {
  id: string;
  title: Localized;
  version: string;
  practice: LessonPractice;
}) {
  const { t } = useApp();
  const [familiar, setFamiliar] = useState(practice.familiar);
  const [autoRetry, setAutoRetry] = useState(practice.gesture_auto_retry);
  const [savingRetry, setSavingRetry] = useState(false);
  const [retryFailed, setRetryFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef<AbortController | null>(null);
  const retryRequest = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (familiar === null) heading.current?.focus({ preventScroll: true });
    return () => request.current?.abort();
  }, [familiar]);
  useEffect(() => () => retryRequest.current?.abort(), []);

  async function choose(value: boolean) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setSaving(true);
    setFailed(false);
    try {
      const saved = await api<{ familiar: boolean }>(`lessons/${id}/familiarity`, {
        method: 'PATCH',
        body: json({ familiar: value }),
        signal: controller.signal,
      });
      if (!controller.signal.aborted) setFamiliar(saved.familiar);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  async function saveRetryMode(automatic: boolean) {
    if (retryRequest.current) return;
    const controller = new AbortController();
    retryRequest.current = controller;
    setSavingRetry(true);
    setRetryFailed(false);
    try {
      const saved = await api<{ gesture_auto_retry: boolean }>('preferences', {
        method: 'PATCH',
        body: json({ gesture_auto_retry: automatic }),
        signal: controller.signal,
      });
      if (!controller.signal.aborted) setAutoRetry(saved.gesture_auto_retry);
    } catch {
      if (!controller.signal.aborted) setRetryFailed(true);
    } finally {
      retryRequest.current = null;
      if (!controller.signal.aborted) setSavingRetry(false);
    }
  }

  return familiar === null ? (
    <>
      <LessonExit />
      <section className="lesson-question alphabet-intro" aria-busy={saving}>
        <div className="alphabet-intro-mark" aria-hidden="true">
          <Hand size={32} />
        </div>
        <p className="alphabet-track">{t('Русский жестовый язык', 'Орыс ым тілі')}</p>
        <h1 ref={heading} tabIndex={-1}>
          {t('Вы знаете жестовый алфавит?', 'Ым әліпбиін білесіз бе?')}
        </h1>
        <p className="alphabet-intro-description">
          {t(
            'Начнём с трёх букв. Если вы только знакомитесь с алфавитом, покажем подсказки.',
            'Үш әріптен бастайық. Әліпбиді енді үйреніп жүрсеңіз, кеңес көрсетеміз.',
          )}
        </p>
        <div className="lesson-choices">
          <button
            type="button"
            className="lesson-choice"
            disabled={saving}
            onClick={() => void choose(true)}
          >
            <span className="alphabet-choice-icon">
              <Check size={21} />
            </span>
            <span>{t('Да, знаю', 'Иә, білемін')}</span>
            <ArrowRight size={19} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="lesson-choice"
            disabled={saving}
            onClick={() => void choose(false)}
          >
            <span className="alphabet-choice-icon">
              <BookOpen size={21} />
            </span>
            <span>{t('Пока не знаю', 'Әлі білмеймін')}</span>
            <ArrowRight size={19} aria-hidden="true" />
          </button>
        </div>
        {failed && (
          <p className="alphabet-error" role="alert">
            {t(
              'Не удалось сохранить ответ. Выберите ещё раз.',
              'Жауап сақталмады. Қайта таңдаңыз.',
            )}
          </p>
        )}
      </section>
    </>
  ) : autoRetry === null ? (
    <RetryModeChoice onChoose={saveRetryMode} saving={savingRetry} failed={retryFailed} />
  ) : (
    <CameraExercise
      id={id}
      title={title}
      version={version}
      practice={practice}
      familiar={familiar}
      autoRetry={autoRetry}
      onAutoRetryChange={saveRetryMode}
      savingRetry={savingRetry}
      retryFailed={retryFailed}
    />
  );
}

function RetryModeChoice({
  onChoose,
  saving,
  failed,
}: {
  onChoose: (automatic: boolean) => void;
  saving: boolean;
  failed: boolean;
}) {
  const { t } = useApp();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <>
      <LessonExit />
      <section className="lesson-question alphabet-intro" aria-busy={saving}>
        <div className="alphabet-intro-mark" aria-hidden="true">
          <RotateCcw size={32} />
        </div>
        <h1 ref={heading} tabIndex={-1}>
          {t('Как повторять жест после ошибки?', 'Қатеден кейін ымды қалай қайталайсыз?')}
        </h1>
        <p className="alphabet-intro-description">
          {t('Режим можно изменить во время урока.', 'Режимді сабақ кезінде өзгертуге болады.')}
        </p>
        <div className="lesson-choices">
          <button
            type="button"
            className="lesson-choice"
            disabled={saving}
            onClick={() => onChoose(false)}
          >
            <span className="alphabet-choice-icon" aria-hidden="true">
              <Hand size={21} />
            </span>
            <span>{t('Повторять вручную', 'Қолмен қайталау')}</span>
            <ArrowRight size={19} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="lesson-choice"
            disabled={saving}
            onClick={() => onChoose(true)}
          >
            <span className="alphabet-choice-icon" aria-hidden="true">
              <Clock3 size={21} />
            </span>
            <span>{t('Повторять через 3 секунды', '3 секундтан кейін қайталау')}</span>
            <ArrowRight size={19} aria-hidden="true" />
          </button>
        </div>
        {failed && <RetryPreferenceError />}
      </section>
    </>
  );
}

function RetryPreferenceError() {
  const { t } = useApp();
  return (
    <p className="alphabet-error alphabet-retry-error" role="alert">
      {t(
        'Режим повтора не сохранился. Попробуйте снова.',
        'Қайталау режимі сақталмады. Қайталап көріңіз.',
      )}
    </p>
  );
}

function CameraExercise({
  id,
  title,
  version,
  practice,
  familiar,
  autoRetry,
  onAutoRetryChange,
  savingRetry,
  retryFailed,
}: {
  id: string;
  title: Localized;
  version: string;
  practice: LessonPractice;
  familiar: boolean;
  autoRetry: boolean;
  onAutoRetryChange: (automatic: boolean) => void;
  savingRetry: boolean;
  retryFailed: boolean;
}) {
  const { t, locale, refresh } = useApp();
  const sounds = useLessonSounds();
  const [consented, setConsented] = useState(practice.camera_consent);
  const [consentChecked, setConsentChecked] = useState(false);
  const [consentError, setConsentError] = useState(false);
  const [savingConsent, setSavingConsent] = useState(false);
  const [step, setStep] = useState(0);
  const [stage, setStage] = useState<RecognitionStage>('idle');
  const [error, setError] = useState<RecognitionError | null>(null);
  const [feedback, setFeedback] = useState<Recognition | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [retrySeconds, setRetrySeconds] = useState(autoRetrySeconds);
  const overlay = useRef<HTMLCanvasElement>(null);
  const checking = useRef(false);
  const consentRequest = useRef<AbortController | null>(null);
  const runId = useRef('');
  const pending = useRef<GestureAttempt | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const actionButton = useRef<HTMLButtonElement>(null);
  const landmarks = useCameraLandmarks(overlay);
  const camera = useCamera({
    onRelease() {
      checking.current = false;
      pending.current = null;
      landmarks.clear();
    },
  });
  const correct = feedback?.status === 'matched';
  const wrong = feedback?.status === 'different' && camera.state === 'on';
  const countingDown = wrong && autoRetry && !savingRetry;
  const { letter, hint } = practice.steps[step];
  const total = practice.steps.length;

  useEffect(() => () => consentRequest.current?.abort(), []);
  useEffect(() => {
    if (!showResult) heading.current?.focus({ preventScroll: true });
  }, [showResult, step]);
  useEffect(() => {
    if (correct || (wrong && !autoRetry)) actionButton.current?.focus({ preventScroll: true });
  }, [correct, wrong, autoRetry]);

  const retryAutomatically = useEffectEvent(() => {
    if (countingDown && !document.hidden) void recognize();
  });
  useEffect(() => {
    setRetrySeconds(autoRetrySeconds);
    if (!countingDown) return;
    const deadline = performance.now() + autoRetrySeconds * 1000;
    let timer: number;
    function tick() {
      const remaining = deadline - performance.now();
      if (remaining <= 0) {
        retryAutomatically();
        return;
      }
      const seconds = Math.ceil(remaining / 1000);
      setRetrySeconds(seconds);
      timer = window.setTimeout(tick, remaining - (seconds - 1) * 1000);
    }
    timer = window.setTimeout(tick, 1000);
    return () => window.clearTimeout(timer);
  }, [countingDown, feedback]);

  async function startCamera() {
    if ((!consented && !consentChecked) || consentRequest.current || correct || document.hidden)
      return;
    sounds.unlock();
    setFeedback(null);
    setError(null);
    if (!consented) {
      const controller = new AbortController();
      consentRequest.current = controller;
      setSavingConsent(true);
      setConsentError(false);
      try {
        await api('learning/camera-consent', {
          method: 'POST',
          body: json({ camera_consent: true }),
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setConsented(true);
        setConsentChecked(false);
      } catch {
        if (!controller.signal.aborted) setConsentError(true);
        return;
      } finally {
        consentRequest.current = null;
        if (!controller.signal.aborted) setSavingConsent(false);
      }
    }
    if (document.hidden) return;
    const signal = await camera.start();
    if (signal) void recognize(signal);
  }

  async function switchCamera() {
    if (stage === 'grading') return;
    const signal = await camera.switchCamera();
    if (signal && !feedback && !error) void recognize(signal);
  }

  async function recognize(signal = camera.activeSignal(), targetStep = step) {
    const video = camera.video.current;
    if (!video || !signal || signal.aborted || checking.current) return;
    sounds.unlock();
    checking.current = true;
    setFeedback(null);
    setError(null);
    try {
      if (!pending.current) {
        setStage('connecting');
        runId.current ||= crypto.randomUUID();
        const attempt = { version, client_id: runId.current, step: targetStep };
        const { ticket } = await api<{ ticket: string }>(`lessons/${id}/gesture-session`, {
          method: 'POST',
          body: json(attempt),
          signal,
        });
        await watchGesture(video, ticket, signal, () => setStage('listening'), landmarks.show);
        signal.throwIfAborted();
        pending.current = { ...attempt, ticket };
      }
      setStage('grading');
      landmarks.clear();
      const result = await api<Recognition>(`lessons/${id}/gesture`, {
        method: 'POST',
        body: json(pending.current),
        signal,
      });
      if (signal.aborted) return;
      pending.current = null;
      setFeedback(result);
      void sounds.play(result.status === 'matched' ? 'correct' : 'incorrect');
      if (result.status === 'matched' && result.result) void refresh();
    } catch (e) {
      if (!signal.aborted) {
        const status = e instanceof ApiError ? e.status : null;
        if (status === 403) {
          setConsented(false);
          stopCamera();
          return;
        }
        if (status === 409) pending.current = null;
        setError(status === 503 ? 'service' : status === 409 ? 'expired' : 'connection');
      }
    } finally {
      if (!signal.aborted) {
        landmarks.clear();
        checking.current = false;
        setStage('idle');
      }
    }
  }

  function stopCamera() {
    camera.stop();
    setStage('idle');
  }

  if (showResult && correct && feedback.result) {
    return (
      <LessonFinish
        result={feedback.result}
        onRepeat={() => {
          runId.current = '';
          setStep(0);
          setShowResult(false);
          setFeedback(null);
        }}
      />
    );
  }

  const genericCameraError = t(
    'Не удалось получить изображение с камеры.',
    'Камерадан кескін алынбады.',
  );
  const cameraErrors = {
    insecure: t(
      'Камера доступна через HTTPS или localhost.',
      'Камера HTTPS немесе localhost арқылы қолжетімді.',
    ),
    denied: t(
      'Разрешите доступ к камере в настройках браузера и попробуйте снова.',
      'Браузер баптауларында камераға рұқсат беріп, қайта көріңіз.',
    ),
    missing: t(
      'Камера не найдена. Подключите её и попробуйте снова.',
      'Камера табылмады. Оны қосып, қайта көріңіз.',
    ),
    switch: t(
      'Не удалось переключить камеру. Попробуйте включить её снова.',
      'Камераны ауыстыру мүмкін болмады. Оны қайта қосып көріңіз.',
    ),
    disconnected: t(
      'Камера отключилась. Включите её снова, чтобы продолжить.',
      'Камера өшіп қалды. Жалғастыру үшін оны қайта қосыңыз.',
    ),
    other: genericCameraError,
  };
  const errors = {
    service: t('Сервис распознавания сейчас недоступен.', 'Тану сервисі қазір қолжетімсіз.'),
    connection: t('Связь с сервисом распознавания прервалась.', 'Тану сервисімен байланыс үзілді.'),
    expired: t('Проверка прервалась.', 'Тексеру үзілді.'),
  };
  const status = {
    idle: '',
    connecting: t('Подключаем распознавание…', 'Тану сервисіне қосылуда…'),
    listening: t(
      'Ждём жест. Держите кисть и плечи в кадре.',
      'Ымды күтіп тұрмыз. Қолыңыз бен иығыңыз кадрда көрінсін.',
    ),
    grading: t('Проверяем жест…', 'Ым тексерілуде…'),
  };
  const wrongTitle = t('Распознан другой жест', 'Басқа ым танылды');
  const retryLabel = t('Попробовать снова', 'Қайталап көру');

  return (
    <div className="alphabet-session">
      <LessonExit />
      <LessonSessionHeader title={title[locale]} completed={step + Number(correct)} total={total} />
      <section className="lesson-question alphabet-exercise">
        <div className="alphabet-prompt">
          <div className="alphabet-exercise-heading">
            <span className="alphabet-letter" aria-hidden="true">
              {letter}
            </span>
            <div>
              <p className="alphabet-track">{t('Русский жестовый язык', 'Орыс ым тілі')}</p>
              <h1 ref={heading} tabIndex={-1}>
                {t(`Покажите букву «${letter}»`, `«${letter}» әрпін көрсетіңіз`)}
              </h1>
            </div>
          </div>
          <div className="alphabet-options">
            <details className="lesson-hint alphabet-hint" open={!familiar}>
              <summary>{t('Как показать букву', 'Әріпті қалай көрсетуге болады')}</summary>
              <p>{hint[locale]}</p>
            </details>
            <button
              type="button"
              className="alphabet-auto-retry"
              role="switch"
              aria-checked={autoRetry}
              aria-busy={savingRetry}
              disabled={savingRetry}
              onClick={() => onAutoRetryChange(!autoRetry)}
            >
              <span className="alphabet-retry-track" aria-hidden="true" />
              {t('Автоповтор', 'Автоқайталау')}
            </button>
          </div>
          {retryFailed && <RetryPreferenceError />}
        </div>
        <div className="alphabet-camera">
          <CameraViewport
            camera={camera}
            overlay={overlay}
            title={
              correct
                ? t('Камера выключена', 'Камера өшірулі')
                : !consented
                  ? t('Распознавание жестов', 'Ымдарды тану')
                  : undefined
            }
            description={
              !consented && !correct
                ? t(
                    'Кадры с камеры отправляются на сервер Qolym для проверки жеста без записи.',
                    'Ымды тексеру үшін камера кадрлары Qolym серверіне жіберіледі және сақталмайды.',
                  )
                : undefined
            }
            consent={
              !correct &&
              !consented && (
                <label className="alphabet-consent">
                  <input
                    type="checkbox"
                    checked={consentChecked}
                    disabled={savingConsent}
                    onChange={(event) => setConsentChecked(event.target.checked)}
                  />
                  {t(
                    'Разрешаю отправку кадров для проверки жеста.',
                    'Ымды тексеру үшін кадрларды жіберуге келісемін.',
                  )}
                </label>
              )
            }
            error={
              consentError
                ? t(
                    'Согласие не сохранилось. Попробуйте снова.',
                    'Келісім сақталмады. Қайталап көріңіз.',
                  )
                : !correct && camera.error
                  ? cameraErrors[camera.error.reason]
                  : undefined
            }
            startLabel={
              savingConsent
                ? t('Сохраняем согласие…', 'Келісім сақталуда…')
                : t('Включить камеру', 'Камераны қосу')
            }
            startDisabled={savingConsent || (!consented && !consentChecked)}
            switchDisabled={stage === 'grading'}
            onStart={correct ? undefined : () => void startCamera()}
            onSwitch={() => void switchCamera()}
            onStop={stopCamera}
          />
          <div className="alphabet-status" role="status" aria-live="polite" aria-atomic="true">
            {camera.state === 'on' &&
              (error ? (
                <ErrorBox message={errors[error]} retry={() => void recognize()} />
              ) : (
                status[stage]
              ))}
          </div>
        </div>
      </section>
      <LessonActionBar
        feedback={
          correct
            ? {
                correct: true,
                title: t('Верно! Отлично!', 'Дұрыс! Жарайсыз!'),
                detail: t(`Вы показали букву «${letter}».`, `«${letter}» әрпін көрсеттіңіз.`),
              }
            : wrong
              ? {
                  correct: false,
                  title: wrongTitle,
                  detail: countingDown ? (
                    <>
                      {t(
                        `Модель распознала «${feedback.labels.ru}».`,
                        `Модель «${feedback.labels.kk}» ымын таныды.`,
                      )}{' '}
                      <span className="alphabet-retry-countdown" aria-hidden="true">
                        {t('Повтор через', 'Қайталауға')} <b>{retrySeconds}</b> с
                      </span>
                      <span className="sr-only">
                        {t(
                          'Автоповтор через 3 секунды.',
                          '3 секундтан кейін автоматты түрде қайталанады.',
                        )}
                      </span>
                    </>
                  ) : (
                    t(
                      `Модель распознала «${feedback.labels.ru}». Покажите «${letter}» ещё раз.`,
                      `Модель «${feedback.labels.kk}» ымын таныды. «${letter}» әрпін қайта көрсетіңіз.`,
                    )
                  ),
                }
              : undefined
        }
        action={correct ? t('Продолжить', 'Жалғастыру') : retryLabel}
        actionRef={actionButton}
        onAction={() => {
          if (correct) {
            sounds.unlock();
            if (feedback.result) {
              stopCamera();
              setShowResult(true);
              void sounds.play('results');
            } else if (step + 1 < total) {
              setStep(step + 1);
              setFeedback(null);
              if (camera.state === 'on') void recognize(camera.activeSignal(), step + 1);
            }
          } else {
            void recognize();
          }
        }}
      />
    </div>
  );
}
