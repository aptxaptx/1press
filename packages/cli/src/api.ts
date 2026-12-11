import { KEYS_URL, VERSION } from './version.js';

export type ErrorKind = 'network' | 'timeout' | 'http' | 'invalid';

export class ApiError extends Error {
  constructor(
    public readonly kind: ErrorKind,
    message: string,
    public readonly status = 0,
    public readonly code = '',
    public readonly retryAfter?: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ClientOptions {
  baseUrl: string;
  key?: string;
  fetch: typeof fetch;
}

type Query = Record<string, string | number | undefined>;

export class Client {
  readonly baseUrl: string;
  readonly key?: string;
  private readonly fetchFn: typeof fetch;

  constructor(o: ClientOptions) {
    this.baseUrl = o.baseUrl.replace(/\/+$/, '');
    this.key = o.key?.trim() || undefined;
    this.fetchFn = o.fetch;
  }

  get<T>(path: string, query: Query = {}, timeoutMs = 30_000): Promise<T> {
    return this.request<T>('GET', path, query, undefined, timeoutMs);
  }

  post<T>(path: string, body: unknown, timeoutMs = 30_000): Promise<T> {
    return this.request<T>('POST', path, {}, body, timeoutMs);
  }

  private async request<T>(
    method: string,
    path: string,
    query: Query,
    body: unknown,
    timeoutMs: number,
  ): Promise<T> {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && String(v) !== '') qs.set(k, String(v));
    }
    const url = `${this.baseUrl}${path}${qs.size ? `?${qs}` : ''}`;
    const headers: Record<string, string> = {
      accept: 'application/json',
      'user-agent': `1press-cli/${VERSION} (node ${process.versions.node})`,
    };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (this.key) headers.authorization = `Bearer ${this.key}`;

    let res: Response;
    try {
      res = await this.fetchFn(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (e) {
      const name = (e as { name?: string }).name;
      if (name === 'TimeoutError' || name === 'AbortError') {
        throw new ApiError(
          'timeout',
          `1press did not answer within ${Math.round(timeoutMs / 1000)} seconds. Try again in a minute.`,
        );
      }
      throw new ApiError(
        'network',
        `Could not reach 1press at ${this.baseUrl}. Check your connection, or set ONEPRESS_API_URL.`,
      );
    }

    const text = await res.text();
    let data: unknown;
    try {
      data = text ? JSON.parse(text) : undefined;
    } catch {
      data = undefined;
    }

    if (!res.ok) {
      const err = (data as { error?: { code?: string; message?: string } } | undefined)?.error;
      throw new ApiError(
        'http',
        err?.message || res.statusText || `HTTP ${res.status}`,
        res.status,
        err?.code ?? '',
        parseRetryAfter(res.headers.get('retry-after')),
      );
    }
    if (data === undefined) {
      throw new ApiError(
        'invalid',
        `Unexpected answer from ${this.baseUrl}. Is ONEPRESS_API_URL right?`,
        res.status,
      );
    }
    return data as T;
  }
}

export function parseRetryAfter(v: string | null): number | undefined {
  if (!v) return undefined;
  const n = Number(v.trim());
  if (Number.isFinite(n)) return Math.max(1, Math.ceil(n));
  const at = Date.parse(v);
  if (Number.isNaN(at)) return undefined;
  return Math.max(1, Math.ceil((at - Date.now()) / 1000));
}

/** A plain-words message for any error, with the next step. */
export function friendlyError(e: unknown, hasKey: boolean): string {
  if (!(e instanceof ApiError)) {
    return e instanceof Error ? e.message : String(e);
  }
  if (e.kind !== 'http') return e.message;
  switch (e.status) {
    case 401:
      return hasKey
        ? `Your API key was not accepted. Check ONEPRESS_API_KEY or --key, or create a new key at ${KEYS_URL}.`
        : `This needs an API key. Create one at ${KEYS_URL}, then set ONEPRESS_API_KEY or pass --key.`;
    case 403:
      return `Your key cannot do that. ${e.message}`;
    case 404:
      return `Not found. ${e.message === 'Not Found' ? '' : e.message}`.trim();
    case 429: {
      const wait = e.retryAfter
        ? `Try again in ${e.retryAfter} seconds.`
        : 'Try again in a minute.';
      const more = hasKey ? '' : ` A free API key gives a higher limit: ${KEYS_URL}.`;
      return `Too many requests. ${wait}${more}`;
    }
    default:
      if (e.status >= 500) {
        return `1press had a problem (HTTP ${e.status}). Try again in a minute.`;
      }
      return e.message;
  }
}
