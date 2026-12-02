import { z } from 'zod';

const mlBase = () => process.env.ML_URL || 'http://127.0.0.1:8765';

export type LessonBinding = {
  user_id: string;
  lesson_id: string;
  version: string;
  client_id: string;
  step: string;
};
export const streamTicket = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const gestureResult = z.object({
  sign_id: z.string().min(1),
  labels: z.object({ ru: z.string(), kk: z.string() }),
});

async function lessonRequest(path: string, body: LessonBinding & { ticket?: string }) {
  try {
    return await fetch(mlBase() + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Qolym-Internal': 'lesson' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    return null;
  }
}

export async function mlLessonTicket(binding: LessonBinding) {
  const response = await lessonRequest('/lesson-ticket', binding);
  if (!response?.ok) return null;
  return streamTicket.safeParse((await response.json().catch(() => null))?.ticket).data ?? null;
}

export async function mlLessonResult(binding: LessonBinding, ticket: string) {
  const response = await lessonRequest('/lesson-result', { ...binding, ticket });
  if (response?.status === 404) return { status: 'missing' } as const;
  if (!response?.ok) return { status: 'unavailable' } as const;
  const result = gestureResult.safeParse(await response.json().catch(() => null));
  return result.success
    ? { status: 'recognized' as const, ...result.data }
    : { status: 'unavailable' as const };
}

export async function mlHealth(): Promise<{
  version: string;
  dictionary: string;
  dictionaries?: Partial<Record<'kk' | 'ru', string>>;
  signs: number;
} | null> {
  try {
    const res = await fetch(mlBase() + '/health', { signal: AbortSignal.timeout(1500) });
    if (!res.ok) return null;
    const info = await res.json();
    return info.signs === 128 && typeof info.version === 'string' ? info : null;
  } catch {
    return null;
  }
}

export async function mlTicket(
  outputLocale: 'kk' | 'ru',
): Promise<{ ticket: string; modelVersion: string } | null> {
  try {
    const res = await fetch(`${mlBase()}/ticket?output_locale=${outputLocale}`, {
      method: 'POST',
      headers: { 'X-Qolym-Internal': 'session' },
      signal: AbortSignal.timeout(2000),
    });
    if (res.ok) {
      const info = await res.json();
      // Older ML services only issue Kazakh tickets without declaring a locale.
      if (
        typeof info.ticket === 'string' &&
        (info.output_locale === outputLocale ||
          (outputLocale === 'kk' && info.output_locale === undefined))
      ) {
        return {
          ticket: info.ticket,
          modelVersion: info.model_version ?? 'qolym-rsl-128-v1',
        };
      }
    }
  } catch {
    /* Service may be starting. */
  }
  return null;
}
