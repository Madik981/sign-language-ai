const mlBase = () => process.env.ML_URL || 'http://127.0.0.1:8765';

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
