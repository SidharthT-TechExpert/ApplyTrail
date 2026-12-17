import type { ApiErrorResponse } from '@jobtrack/shared';

const API_BASE_URL = (import.meta.env.VITE_API_URL ?? '/api/v1').replace(/\/+$/, '');
const CSRF_COOKIE_NAME = 'csrf_token';

export class ApiClientError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string,
    public readonly details?: ApiErrorResponse,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const match = document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${encodeURIComponent(name)}=`));
  return match ? decodeURIComponent(match.split('=')[1] ?? '') : null;
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  allowStatusCodes?: number[];
}

export async function apiClient<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { body, headers: customHeaders, method = 'GET', allowStatusCodes = [], ...rest } = options;
  const upperMethod = method.toUpperCase();
  const headers = new Headers(customHeaders);

  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }

  let serializedBody: BodyInit | undefined;
  if (body !== undefined) {
    if (body instanceof FormData || typeof body === 'string') {
      serializedBody = body;
    } else {
      headers.set('Content-Type', 'application/json');
      serializedBody = JSON.stringify(body);
    }
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(upperMethod)) {
    const csrfToken = readCookie(CSRF_COOKIE_NAME);
    if (csrfToken && !headers.has('X-CSRF-Token')) {
      headers.set('X-CSRF-Token', csrfToken);
    }
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const response = await fetch(`${API_BASE_URL}${normalizedPath}`, {
    ...rest,
    method: upperMethod,
    credentials: 'include',
    headers,
    body: serializedBody,
  });

  const text = await response.text();
  let parsed: unknown = undefined;
  if (text.length > 0) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = undefined;
    }
  }

  if (!response.ok && !allowStatusCodes.includes(response.status)) {
    const errorPayload = parsed as ApiErrorResponse | undefined;
    const message = Array.isArray(errorPayload?.message)
      ? errorPayload.message.join(', ')
      : (errorPayload?.message ?? `Request failed with status ${response.status}`);
    throw new ApiClientError(response.status, message, errorPayload);
  }

  return parsed as T;
}
