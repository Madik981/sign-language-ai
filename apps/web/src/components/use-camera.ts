'use client';

import { useEffect, useRef, useState } from 'react';

type CameraError = 'insecure' | 'denied' | 'missing' | 'switch' | 'disconnected' | 'other';

export function useCamera(options: { onRequest?: () => void; onRelease?: () => void } = {}) {
  const [state, setState] = useState<'off' | 'requesting' | 'switching' | 'on'>('off');
  const [error, setError] = useState<{ reason: CameraError; message?: string } | null>(null);
  const [devices, setDevices] = useState<string[]>([]);
  const [mirrored, setMirrored] = useState(true);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const session = useRef<AbortController | null>(null);
  const activeDevice = useRef<string | undefined>(undefined);
  const callbacks = useRef(options);
  callbacks.current = options;

  function release() {
    session.current?.abort();
    session.current = null;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    callbacks.current.onRelease?.();
  }

  function stop() {
    release();
    setState('off');
  }

  useEffect(() => {
    const pause = () => {
      if (document.hidden) stop();
    };
    document.addEventListener('visibilitychange', pause);
    window.addEventListener('pagehide', stop);
    return () => {
      document.removeEventListener('visibilitychange', pause);
      window.removeEventListener('pagehide', stop);
      release();
    };
  }, []);

  useEffect(() => {
    if (state !== 'on') return;
    const media = navigator.mediaDevices;
    if (!media?.enumerateDevices) return;
    let active = true;
    async function refreshDevices() {
      const devices = await media.enumerateDevices().catch(() => []);
      if (active) {
        setDevices([
          ...new Set(
            devices
              .filter(({ kind }) => kind === 'videoinput')
              .map(({ deviceId }) => deviceId)
              .filter(Boolean),
          ),
        ]);
      }
    }
    void refreshDevices();
    media.addEventListener?.('devicechange', refreshDevices);
    return () => {
      active = false;
      media.removeEventListener?.('devicechange', refreshDevices);
    };
  }, [state]);

  async function start(deviceId?: string) {
    stop();
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError({ reason: 'insecure' });
      return;
    }
    const controller = new AbortController();
    session.current = controller;
    const { signal } = controller;
    setState(deviceId ? 'switching' : 'requesting');
    if (!deviceId) setDevices([]);
    try {
      callbacks.current.onRequest?.();
      const current = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }),
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      });
      if (signal.aborted || !video.current) {
        current.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = current;
      const track = current.getVideoTracks()[0];
      const settings = track.getSettings();
      activeDevice.current = settings.deviceId ?? deviceId;
      setMirrored(settings.facingMode !== 'environment');
      track.addEventListener(
        'ended',
        () => {
          if (signal.aborted) return;
          stop();
          setError({ reason: 'disconnected' });
        },
        { once: true },
      );
      video.current.srcObject = current;
      await video.current.play();
      if (signal.aborted) return;
      setState('on');
      return signal;
    } catch (e) {
      if (signal.aborted) return;
      stop();
      const error = e as Error;
      if (error.name === 'NotAllowedError') setError({ reason: 'denied' });
      else if (deviceId) setError({ reason: 'switch' });
      else if (error.name === 'NotFoundError') setError({ reason: 'missing' });
      else setError({ reason: 'other', message: error.message });
    }
  }

  function switchCamera() {
    if (state !== 'on' || devices.length < 2) return;
    const current = devices.indexOf(activeDevice.current ?? devices[0]);
    return start(devices[(current + 1) % devices.length]);
  }

  return {
    state,
    error,
    video,
    mirrored,
    start,
    stop,
    switchCamera,
    canSwitch: devices.length > 1,
    activeSignal: () => session.current?.signal,
  };
}
