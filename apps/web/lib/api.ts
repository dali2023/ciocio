export class ApiError extends Error { constructor(public status: number, public code: string, message: string, public details?: any) { super(message); } }
/** status 0 = pas de réponse : l'issue de l'opération est inconnue. */
export async function api<T = any>(path: string, o: { method?: string; body?: unknown; headers?: Record<string, string> } = {}): Promise<T> {
  let r: Response; const form = o.body instanceof FormData;
  try { r = await fetch(`/api/v1${path}`, { method: o.method ?? (o.body === undefined ? 'GET' : 'POST'), credentials: 'same-origin', cache: 'no-store', headers: { ...(o.body !== undefined && !form ? { 'content-type': 'application/json' } : {}), ...o.headers }, body: o.body === undefined ? undefined : form ? (o.body as FormData) : JSON.stringify(o.body) }); }
  catch { throw new ApiError(0, 'NETWORK', 'Connexion interrompue. Réessayez.'); }
  const text = await r.text(); let j: any = null; try { j = text ? JSON.parse(text) : null; } catch { /* réponse non JSON */ }
  if (!r.ok) throw new ApiError(r.status >= 502 ? 0 : r.status, j?.code ?? 'HTTP', (Array.isArray(j?.details) && typeof j.details[0] === 'string' ? j.details[0] : j?.message) ?? 'Le service est momentanément indisponible.', j?.details);
  return j as T;
}
