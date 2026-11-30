/** UC-04 Alt-08: fired on any 401 ERR-UC04-05; SessionExpiryWatcher decides whether it matters. */
export const SESSION_EXPIRED_EVENT = 'vcraft:session-expired';
const SESSION_EXPIRED = 'ERR-UC04-05';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/**
 * Browser: same-origin `/api/v1`, proxied to the API by the Next.js rewrite (next.config.ts),
 * so the HttpOnly session cookie is sent automatically and no CORS is involved.
 * Server (RSC / route handlers): call the API directly. Forward the user's cookie yourself
 * (`headers: { cookie: (await cookies()).toString() }`) when the call needs the session.
 */
function apiBaseUrl(): string {
  if (typeof window !== 'undefined') return '/api/v1';
  const internal = (process.env.API_INTERNAL_URL ?? 'http://localhost:3001').replace(/\/$/, '');
  return `${internal}/api/v1`;
}

interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  idempotencyKey?: string;
}

export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { body, headers, idempotencyKey, ...rest } = options;
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;

  const reqHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...(body !== undefined && !isForm ? { 'Content-Type': 'application/json' } : {}),
    ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    ...(headers as Record<string, string>),
  };

  const response = await fetch(`${apiBaseUrl()}${normalizedPath}`, {
    ...rest,
    credentials: 'include',
    headers: reqHeaders,
    body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && data?.code === SESSION_EXPIRED && typeof window !== 'undefined') {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    throw new ApiError(
      response.status,
      data?.code ?? 'ERR-SYS-04',
      data?.message ?? 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.',
      data?.details,
    );
  }

  return data as T;
}
