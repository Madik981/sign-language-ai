'use client';

import { useId, type ReactNode, type RefObject } from 'react';
import { Camera, CameraOff, RotateCcw } from './icons';
import { useApp } from './provider';
import { ErrorBox } from './ui';
import type { useCamera } from './use-camera';

export function CameraViewport({
  camera,
  overlay,
  title,
  description,
  consent,
  error,
  startDisabled,
  startLabel,
  switchDisabled,
  onStart,
  onSwitch,
  onStop,
  children,
}: {
  camera: ReturnType<typeof useCamera>;
  overlay: RefObject<HTMLCanvasElement | null>;
  title?: string;
  description?: string;
  consent?: ReactNode;
  error?: string;
  startDisabled?: boolean;
  startLabel?: string;
  switchDisabled?: boolean;
  onStart?: () => void;
  onSwitch: () => void;
  onStop: () => void;
  children?: ReactNode;
}) {
  const { t } = useApp();
  const descriptionId = useId();
  const requesting = camera.state === 'requesting';
  const switching = camera.state === 'switching';
  const live = camera.state === 'on';
  const switchLabel = t('Переключить камеру', 'Камераны ауыстыру');
  const stopLabel = t('Выключить камеру', 'Камераны өшіру');

  return (
    <div className="camera-viewport">
      <video
        ref={camera.video}
        autoPlay
        muted
        playsInline
        className={camera.mirrored ? 'mirrored' : ''}
        aria-label={t('Локальное превью камеры', 'Камераның жергілікті көрінісі')}
      />
      {live && (
        <>
          <canvas
            ref={overlay}
            className={camera.mirrored ? 'hand-overlay mirrored' : 'hand-overlay'}
            aria-hidden="true"
          />
          <div className="camera-frame" aria-hidden="true" />
          {children}
        </>
      )}
      {(camera.state === 'off' || requesting) && (
        <div className="camera-placeholder">
          {title && <h3>{title}</h3>}
          {description && <p id={descriptionId}>{description}</p>}
          {consent}
          {onStart && (
            <button
              type="button"
              className="button button-primary"
              aria-describedby={description ? descriptionId : undefined}
              disabled={requesting || startDisabled}
              onClick={onStart}
            >
              <Camera size={18} />
              <span>
                {requesting
                  ? t('Ожидаем разрешение...', 'Рұқсат күтілуде...')
                  : (startLabel ??
                    t('Включить камеру и распознавание', 'Камераны қосып, тануды бастау'))}
              </span>
            </button>
          )}
          {requesting && (
            <button type="button" className="text-button" onClick={onStop}>
              {t('Отменить', 'Бас тарту')}
            </button>
          )}
          {error && <ErrorBox message={error} />}
        </div>
      )}
      {switching && (
        <div className="camera-placeholder" role="status">
          {t('Переключаем камеру...', 'Камера ауыстырылуда...')}
        </div>
      )}
      {(live || switching) && (
        <div className="camera-actions">
          {camera.canSwitch && (
            <button
              type="button"
              className="camera-action"
              onClick={() => {
                if (!switching && !switchDisabled) onSwitch();
              }}
              aria-disabled={switching || switchDisabled}
              aria-label={switchLabel}
              title={switchLabel}
            >
              <RotateCcw size={22} />
            </button>
          )}
          <button
            type="button"
            className="camera-action"
            onClick={onStop}
            aria-label={stopLabel}
            title={stopLabel}
          >
            <CameraOff size={21} />
          </button>
        </div>
      )}
    </div>
  );
}
