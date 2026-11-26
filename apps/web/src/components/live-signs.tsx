'use client';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { api, json, type Locale, type Track } from '@/lib/api';
import type { RecognitionToken } from '@/lib/recognition';
import { useApp } from './provider';
import { ErrorBox } from './ui';

type Props = {
  video: RefObject<HTMLVideoElement | null>;
  overlay: RefObject<HTMLCanvasElement | null>;
  track: Track;
  locale: Locale;
  onCommit: (token: RecognitionToken) => boolean;
};

function showTrackedFrame(
  canvas: HTMLCanvasElement,
  frame: HTMLCanvasElement,
  hands: [number, number][][],
) {
  const { width, height } = frame;
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.drawImage(frame, 0, 0);
  const displayScale = Math.max(canvas.clientWidth / width, canvas.clientHeight / height);
  if (!displayScale) return;
  const radius = 2.6 / displayScale;
  ctx.fillStyle = '#58dfc9';
  for (const hand of hands) {
    for (const [x, y] of hand) {
      ctx.beginPath();
      ctx.arc(x * width, y * height, radius, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
}

export function LiveSigns({ video, overlay, track, locale, onCommit }: Props) {
  const { t, setOutputLocale } = useApp();
  const [state, setState] = useState<'off' | 'starting' | 'on'>('off');
  const [error, setError] = useState('');
  const [last, setLast] = useState<RecognitionToken | null>(null);
  const [preview, setPreview] = useState('');
  const session = useRef(0);
  const socket = useRef<WebSocket | null>(null);
  const sound = useRef<AudioContext | null>(null);
  const playing = useRef<AudioBufferSourceNode | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const commit = useRef(onCommit);
  commit.current = onCommit;
  const previewUrl = useRef('');
  function release() {
    session.current++;
    const surface = overlay.current;
    surface?.getContext('2d')?.clearRect(0, 0, surface.width, surface.height);
    clearTimeout(timer.current);
    socket.current?.close();
    socket.current = null;
    if (sound.current) void sound.current.close().catch(() => {});
    sound.current = null;
    playing.current = null;
    URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = '';
  }
  useEffect(() => () => release(), []);
  function stop() {
    release();
    setState('off');
    setLast(null);
    setPreview('');
  }
  async function start() {
    stop();
    setError('');
    const run = session.current;
    function fail() {
      if (session.current !== run) return;
      stop();
      setError(
        t(
          'Сервис распознавания недоступен. Попробуйте снова.',
          'Тану сервисі қолжетімсіз. Қайта қосып көріңіз.',
        ),
      );
    }
    setState('starting');
    try {
      const audio = new AudioContext();
      sound.current = audio;
      void audio.resume().catch(() => {});
      const result = await api<{ ticket?: string }>('recognition/attempts', {
        method: 'POST',
        body: json({
          mode: 'word',
          sign_language: track,
          output_locale: locale,
          camera_consent: true,
        }),
      });
      if (session.current !== run) return;
      if (!result.ticket) return fail();
      const url = new URL('/ml-stream', location.href);
      url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(url);
      socket.current = ws;
      ws.binaryType = 'blob';
      ws.onopen = () => ws.send(JSON.stringify({ ticket: result.ticket }));
      ws.onerror = fail;
      ws.onclose = fail;
      // Keep the original frame until its landmarks arrive; only one JPEG is in flight.
      const frame = document.createElement('canvas');
      const frameCtx = frame.getContext('2d');
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      let sent = 0;
      function capture() {
        const v = video.current;
        if (run !== session.current || ws.readyState !== WebSocket.OPEN) return;
        if (!v?.videoWidth || !ctx || !frameCtx) return fail();
        if (frame.width !== v.videoWidth) frame.width = v.videoWidth;
        if (frame.height !== v.videoHeight) frame.height = v.videoHeight;
        frameCtx.drawImage(v, 0, 0);
        const scale = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
        const width = Math.max(1, Math.round(frame.width * scale));
        const height = Math.max(1, Math.round(frame.height * scale));
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        ctx.drawImage(frame, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (run !== session.current || ws.readyState !== WebSocket.OPEN) return;
            if (!blob) return fail();
            sent = performance.now();
            ws.send(blob);
          },
          'image/jpeg',
          0.85,
        );
      }
      let audioVersion = 0;
      ws.onmessage = async ({ data }) => {
        if (run !== session.current) return;
        if (data instanceof Blob) {
          URL.revokeObjectURL(previewUrl.current);
          previewUrl.current = URL.createObjectURL(new Blob([data], { type: 'video/mp4' }));
          setPreview(previewUrl.current);
          return;
        }
        const message = JSON.parse(data);
        if (message.type === 'preview_missing') {
          setError(t('Образец не установлен.', 'Бейне үлгісі орнатылмаған.'));
          return;
        }
        if (overlay.current && Array.isArray(message.hands)) {
          showTrackedFrame(overlay.current, frame, message.hands);
        }
        if (message.type === 'ready') setState('on');
        timer.current = setTimeout(capture, Math.max(0, 1000 / 24 - (performance.now() - sent)));
        if (message.type !== 'token_committed' || !commit.current(message.token)) return;
        setLast(message.preview ? message.token : null);
        const version = ++audioVersion;
        if (!message.audio) {
          setError(
            t(
              'Для озвучки установите пакет медиа (npm run media:pull).',
              'Дыбыстау үшін медиа пакетін орнатыңыз (npm run media:pull).',
            ),
          );
          return;
        }
        try {
          const bytes = Uint8Array.from(atob(message.audio), (c) => c.charCodeAt(0));
          const buffer = await audio.decodeAudioData(bytes.buffer);
          if (run !== session.current || version !== audioVersion) return;
          playing.current?.stop();
          const source = audio.createBufferSource();
          source.buffer = buffer;
          source.connect(audio.destination);
          source.start();
          playing.current = source;
        } catch {
          if (run === session.current)
            setError(t('Не удалось воспроизвести звук.', 'Аудионы ойнату мүмкін болмады.'));
        }
      };
    } catch {
      fail();
    }
  }

  if (track !== 'rsl')
    return <p>{t('Для камеры выберите РЖЯ.', 'Камерамен тану үшін РЖЯ таңдаңыз.')}</p>;
  if (locale !== 'kk')
    return (
      <button className="button button-outline" onClick={() => setOutputLocale('kk')}>
        {t('Выбрать казахский текст для распознавания', 'Тану үшін қазақша мәтінді таңдау')}
      </button>
    );
  return (
    <div className="camera-controls">
      <p>
        {t(
          'Для распознавания кадры отправляются на сервер Qolym и обрабатываются без записи.',
          'Тану кезінде кадрлар Qolym серверіне жіберіліп, сақтаусыз өңделеді.',
        )}
      </p>
      <button
        className="button button-primary"
        onClick={state === 'off' ? () => void start() : stop}
      >
        {state === 'off'
          ? t('Разрешить отправку кадров и начать', 'Кадр жіберуге рұқсат беру және тануды бастау')
          : state === 'starting'
            ? t('Отменить подключение', 'Қосылудан бас тарту')
            : t('Остановить распознавание', 'Тануды тоқтату')}
      </button>
      {last && (
        <button
          className="button button-outline"
          onClick={() => socket.current?.send(JSON.stringify({ preview: last.signId }))}
        >
          {t('Образец', 'Ым үлгісі')} · {last.text}
        </button>
      )}
      {preview && <video src={preview} controls playsInline style={{ width: '100%' }} />}
      {error && <ErrorBox message={error} />}
    </div>
  );
}
