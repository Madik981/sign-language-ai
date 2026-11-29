'use client';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { api, json, type Locale, type Track } from '@/lib/api';
import type { RecognitionToken } from '@/lib/recognition';
import { useApp } from './provider';
import { ErrorBox } from './ui';

type Props = {
  video: RefObject<HTMLVideoElement | null>;
  overlay: RefObject<HTMLCanvasElement | null>;
  sound: RefObject<AudioContext | null>;
  track: Track;
  locale: Locale;
  onCommit: (token: RecognitionToken) => boolean;
};

// Discard old landmarks when the recognition round trip lags behind the live video.
const landmarkLifetimeMs = 250;

function drawLandmarks(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  hands: [number, number][][],
) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, width, height);
  const displayScale = Math.max(canvas.clientWidth / width, canvas.clientHeight / height);
  if (!displayScale) return;
  const radius = 2.6 / displayScale;
  ctx.fillStyle = '#58dfc9';
  ctx.beginPath();
  for (const hand of hands) {
    for (const [x, y] of hand) {
      ctx.moveTo(x * width + radius, y * height);
      ctx.arc(x * width, y * height, radius, 0, 2 * Math.PI);
    }
  }
  ctx.fill();
}

export function LiveSigns({ video, overlay, sound, track, locale, onCommit }: Props) {
  const { t } = useApp();
  const [state, setState] = useState<'off' | 'starting' | 'on'>('off');
  const [error, setError] = useState('');
  const [last, setLast] = useState<RecognitionToken | null>(null);
  const [preview, setPreview] = useState('');
  const session = useRef(0);
  const socket = useRef<WebSocket | null>(null);
  const playing = useRef<AudioBufferSourceNode | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const landmarkTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const commit = useRef(onCommit);
  commit.current = onCommit;
  const previewUrl = useRef('');
  function clearLandmarks() {
    const surface = overlay.current;
    surface?.getContext('2d')?.clearRect(0, 0, surface.width, surface.height);
  }
  function release() {
    session.current++;
    clearTimeout(landmarkTimer.current);
    clearLandmarks();
    clearTimeout(timer.current);
    socket.current?.close();
    socket.current = null;
    playing.current?.stop();
    playing.current = null;
    URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = '';
  }
  useEffect(() => {
    const timerId = setTimeout(() => void start(), 0);
    return () => {
      clearTimeout(timerId);
      release();
    };
  }, []);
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
      const audio = sound.current;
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
      // Only one downsized frame is in flight. The video element handles the live preview.
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      let sent = 0;
      let capturedAt = 0;
      function capture() {
        const v = video.current;
        if (run !== session.current || ws.readyState !== WebSocket.OPEN) return;
        if (!v?.videoWidth || !ctx) return fail();
        const scale = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
        const width = Math.max(1, Math.round(v.videoWidth * scale));
        const height = Math.max(1, Math.round(v.videoHeight * scale));
        if (canvas.width !== width) canvas.width = width;
        if (canvas.height !== height) canvas.height = height;
        capturedAt = performance.now();
        ctx.drawImage(v, 0, 0, width, height);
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
          clearTimeout(landmarkTimer.current);
          const remaining = capturedAt + landmarkLifetimeMs - performance.now();
          if (remaining > 0 && message.hands.length > 0) {
            drawLandmarks(overlay.current, canvas.width, canvas.height, message.hands);
            landmarkTimer.current = setTimeout(clearLandmarks, remaining);
          } else {
            clearLandmarks();
          }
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
          if (!audio) return;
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

  return (
    <div className="camera-controls">
      {state === 'off' ? (
        error && (
          <button className="button button-outline" onClick={() => void start()}>
            {t('Повторить подключение', 'Қайта қосылу')}
          </button>
        )
      ) : (
        <p role="status">
          {state === 'starting'
            ? t('Подключаем распознавание…', 'Тану сервисіне қосылуда…')
            : t('Распознавание включено', 'Ымдарды тану қосулы')}
        </p>
      )}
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
