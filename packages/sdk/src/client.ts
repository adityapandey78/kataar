export interface KataarOptions {
  /** Made under Settings, Developers. Keep it on a server: whoever has it can sell and refund for you. */
  apiKey: string;
  /** Where the API is, such as https://api.example.com. */
  baseUrl: string;
  /** How often a request that got no answer, or an answer that says to come back, is sent again. */
  maxRetries?: number;
  timeoutMs?: number;
  /** Another way to send requests, for tests and proxies. */
  fetch?: typeof fetch;
}

export interface RequestOptions {
  /**
   * Your own name for a change, such as your order number: sent twice, also from another process, it happens once. Left
   * out, every call gets its own, which covers only the retries made here. Kataar remembers it for 24 hours.
   */
  idempotencyKey?: string;
  signal?: AbortSignal;
}

interface RequestInput extends RequestOptions {
  body?: object;
  query?: object;
}

/** The API refused, or could not be reached (`status` 0). */
export class KataarError extends Error {
  readonly status: number;
  /** Stable, to decide by, such as `hold.sold_out`. Null when no business rule was broken. */
  readonly code: string | null;
  readonly details: Record<string, unknown>;

  constructor(
    message: string,
    {
      status,
      code,
      details,
      cause,
    }: {
      status: number;
      code?: string | undefined;
      details?: Record<string, unknown> | undefined;
      cause?: unknown;
    },
  ) {
    super(message, { cause });
    this.name = 'KataarError';
    this.status = status;
    this.code = code ?? null;
    this.details = details ?? {};
  }
}

const SECURE_PROTOCOL = 'https:';
const THIS_COMPUTER = 'localhost';
/** Asking twice changes nothing. */
const READING = 'GET';
const FIRST_WAIT_MS = 500;
const RETRYABLE_STATUSES = new Set([429, 500, 502, 503, 504]);
/** Lost a race against another change, or met its own first try, still being worked on. Asked again, it gets its answer. */
const RETRYABLE_CODES = new Set(['busy.retry', 'idempotency.in_progress']);

export class Client {
  readonly #options: Required<KataarOptions>;

  constructor({
    apiKey,
    baseUrl,
    maxRetries = 2,
    timeoutMs = 30_000,
    fetch = globalThis.fetch,
  }: KataarOptions) {
    const { protocol, hostname, pathname } = new URL(baseUrl);
    if (protocol !== SECURE_PROTOCOL && hostname !== THIS_COMPUTER) {
      throw new TypeError('baseUrl must start with https://, or the key could be read on its way');
    }
    if (pathname !== '/') {
      throw new TypeError('baseUrl is the address of the API without a path');
    }
    this.#options = { apiKey, baseUrl, maxRetries, timeoutMs, fetch };
  }

  async request<T>(method: string, path: string, input: RequestInput): Promise<T> {
    const { maxRetries, timeoutMs, fetch: send } = this.#options;
    const { body, signal } = input;
    const url = this.#buildUrl(path, input.query);
    const headers = this.#buildHeaders(method, input);

    for (let tries = 0; ; tries++) {
      signal?.throwIfAborted();
      const isLastTry = tries >= maxRetries;
      const wait = FIRST_WAIT_MS * 2 ** tries * (1 + Math.random());
      const timeout = AbortSignal.timeout(timeoutMs);
      let response: Response;
      let text: string;
      try {
        response = await send(url, {
          method,
          headers,
          body: body ? JSON.stringify(body) : null,
          signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        });
        text = await response.text();
      } catch (cause) {
        signal?.throwIfAborted();
        if (isLastTry) {
          throw new KataarError('Kataar could not be reached', { status: 0, cause });
        }
        await pause(wait, signal);
        continue;
      }
      if (response.ok) {
        return parseAnswer(response, text) as T;
      }

      const problem = parseErrorBody(text);
      const isRetryable =
        RETRYABLE_STATUSES.has(response.status) || RETRYABLE_CODES.has(problem.code ?? '');
      if (isLastTry || !isRetryable) {
        throw refusedError(response.status, problem);
      }
      const askedToWait = Number(response.headers.get('retry-after')) * 1000;
      await pause(askedToWait || wait, signal);
    }
  }

  #buildUrl(path: string, query: object | undefined): URL {
    const url = new URL(path, this.#options.baseUrl);
    for (const [name, value] of Object.entries(query ?? {})) {
      if (value !== undefined) {
        url.searchParams.set(name, String(value));
      }
    }
    return url;
  }

  #buildHeaders(method: string, { body, idempotencyKey }: RequestInput): Record<string, string> {
    const headers: Record<string, string> = { authorization: `Bearer ${this.#options.apiKey}` };
    if (body) {
      headers['content-type'] = 'application/json';
    }
    // The same key on every try, so a lost answer does not sell twice
    if (method !== READING) {
      headers['idempotency-key'] = idempotencyKey ?? crypto.randomUUID();
    }
    return headers;
  }
}

/** An id as one part of an address. `..` would lead to another route. */
export const part = (id: string): string => {
  if (/^\.{0,2}$/.test(id)) {
    throw new TypeError(`"${id}" is not an id`);
  }
  return encodeURIComponent(id);
};

interface ErrorBody {
  message?: string | string[];
  code?: string;
  details?: Record<string, unknown>;
}

const parseAnswer = (response: Response, text: string): unknown => {
  const isJson = response.headers.get('content-type')?.includes('json');
  return isJson ? JSON.parse(text) : text || undefined;
};

/** What a refusal says. A proxy in between may answer with something that is not ours. */
const parseErrorBody = (text: string): ErrorBody => {
  try {
    const { message, code, details } = JSON.parse(text) as ErrorBody;
    return { ...(message && { message }), ...(code && { code }), ...(details && { details }) };
  } catch {
    return {};
  }
};

const refusedError = (status: number, { message, code, details }: ErrorBody) =>
  new KataarError([message ?? `Kataar answered ${status}`].flat().join('; '), {
    status,
    code,
    details,
  });

const pause = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal?.reason as Error);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal?.addEventListener('abort', stop, { once: true });
  });

/** Every page of a list: `for await (const { orders } of pages((cursor) => kataar.orders.list({ cursor })))`. */
export const pages = async function* <Page extends { nextCursor: string | null }>(
  fetchPage: (cursor: string | undefined) => Promise<Page>,
): AsyncGenerator<Page> {
  let cursor: string | undefined;
  do {
    const page = await fetchPage(cursor);
    yield page;
    cursor = page.nextCursor ?? undefined;
  } while (cursor);
};
