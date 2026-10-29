'use client';

import { useCallback, useEffect, useRef } from 'react';

type Sound = 'correct' | 'incorrect' | 'results';
type SoundBank = {
  context: AudioContext;
  output: GainNode;
  buffers: Record<Sound, Promise<AudioBuffer | null>>;
  source: AudioBufferSourceNode | null;
  request: number;
};

export function useLessonSounds() {
  const bank = useRef<SoundBank | null>(null);

  useEffect(() => {
    if (typeof AudioContext === 'undefined') return;
    let context: AudioContext;
    try {
      context = new AudioContext();
    } catch {
      return;
    }
    const controller = new AbortController();
    const output = context.createGain();
    output.gain.value = 0.75;
    output.connect(context.destination);
    const load = async (sound: Sound) => {
      try {
        const response = await fetch(`/sounds/lesson-${sound}.mp3`, { signal: controller.signal });
        if (!response.ok) return null;
        return await context.decodeAudioData(await response.arrayBuffer());
      } catch {
        return null;
      }
    };
    bank.current = {
      context,
      output,
      buffers: { correct: load('correct'), incorrect: load('incorrect'), results: load('results') },
      source: null,
      request: 0,
    };
    return () => {
      bank.current = null;
      controller.abort();
      void context.close().catch(() => {});
    };
  }, []);

  // Resume during the click, before waiting for the API's answer (mobile autoplay policy).
  const unlock = useCallback(() => {
    const context = bank.current?.context;
    if (context && context.state !== 'closed') void context.resume().catch(() => {});
  }, []);

  const play = useCallback(async (sound: Sound) => {
    const current = bank.current;
    if (!current) return;
    const request = ++current.request;
    const buffer = await current.buffers[sound];
    if (!buffer || bank.current !== current || request !== current.request) return;
    if (current.context.state !== 'running') return;
    current.source?.stop();
    const source = current.context.createBufferSource();
    source.buffer = buffer;
    source.connect(current.output);
    source.onended = () => {
      source.disconnect();
      if (current.source === source) current.source = null;
    };
    current.source = source;
    source.start();
  }, []);

  return { unlock, play };
}
