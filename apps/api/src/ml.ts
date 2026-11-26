const mlBase = () => process.env.ML_URL || 'http://127.0.0.1:8765';

export async function mlHealth(): Promise<{
  version: string;
  dictionary: string;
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

export async function mlTicket(): Promise<string | null> {
  try {
    const res = await fetch(mlBase() + '/ticket', {
      method: 'POST',
      headers: { 'X-Qolym-Internal': 'session' },
      signal: AbortSignal.timeout(2000),
    });
    if (res.ok) return (await res.json()).ticket;
  } catch {
    /* Service may be starting. */
  }
  return null;
}
