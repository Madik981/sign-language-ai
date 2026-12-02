'use client';

import { useRef, type RefObject } from 'react';

export type HandLandmarks = [number, number][][];

// Discard old landmarks when the recognition round trip lags behind the live video.
const landmarkLifetimeMs = 250;

function drawLandmarks(
  canvas: HTMLCanvasElement,
  width: number,
  height: number,
  hands: HandLandmarks,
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

export function useCameraLandmarks(overlay: RefObject<HTMLCanvasElement | null>) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function clear() {
    clearTimeout(timer.current);
    const surface = overlay.current;
    surface?.getContext('2d')?.clearRect(0, 0, surface.width, surface.height);
  }

  function show(hands: HandLandmarks, width: number, height: number, capturedAt: number) {
    const surface = overlay.current;
    if (!surface) return;
    const remaining = capturedAt + landmarkLifetimeMs - performance.now();
    if (remaining <= 0 || !hands.length) {
      clear();
      return;
    }
    clearTimeout(timer.current);
    drawLandmarks(surface, width, height, hands);
    timer.current = setTimeout(clear, remaining);
  }

  return { clear, show };
}
