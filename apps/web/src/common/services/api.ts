import { HTTP_METHOD, type HttpMethod, IDEMPOTENCY_ERROR } from '@kataar/shared';

/** Works in the browser and while rendering on the server; layout.tsx hands the server's value to the browser. */
export const apiUrl =
  (typeof document === 'undefined'
    ? process.env.API_URL
    : document.documentElement.dataset.apiUrl) ?? 'http://localhost:4100';

/** `code` is stable; `message` is written for people. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** After a change that is not a no: it may have happened. */
export class NetworkError extends Error {
  constructor(changing: boolean) {
    super(
      changing
        ? 'No answer came, so we cannot tell whether this was saved. Check your connection, then look again before you repeat it.'
        : UNREACHABLE,
    );
    this.name = 'NetworkError';
  }
}

/** Null when no answer came. */
export const codeOf = (failure: unknown) => (failure instanceof ApiError ? failure.code : null);
export const statusOf = (failure: unknown) => (failure instanceof ApiError ? failure.status : null);

/** The auth client says 0, or nothing, when it reached nobody. */
export const isOutcomeUnknown = (failure: unknown): boolean =>
  !(failure instanceof ApiError) ||
  failure.status === 0 ||
  failure.code === IDEMPOTENCY_ERROR.IN_PROGRESS ||
  (failure.status >= 500 && !failure.code);

/** An outage, or too many requests, is worth another try. */
export const isRefusal = (failure: unknown): failure is ApiError =>
  failure instanceof ApiError && failure.status < 500 && failure.status !== 429;

/** Long enough for a bad connection. */
const GIVE_UP_MS = 20_000;

/** A change is not given up: nobody would know whether it happened. */
export const fetchInTime = (
  url: string | URL | Request,
  init: RequestInit = {},
): Promise<Response> => {
  if (init.method !== HTTP_METHOD.GET) {
    return fetch(url, init);
  }
  const late = AbortSignal.timeout(GIVE_UP_MS);
  return fetch(url, { ...init, signal: init.signal ? AbortSignal.any([init.signal, late]) : late });
};

export const api = <T>(
  method: HttpMethod,
  path: string,
  body?: object,
  headers: Record<string, string> = {},
): Promise<T> => request<T>(apiUrl + path, { method, credentials: 'include', headers }, body);

export const request = async <T>(
  url: string,
  init: Omit<RequestInit, 'body'>,
  body?: object,
): Promise<T> => {
  const changing = init.method !== HTTP_METHOD.GET;
  const response = await fetchInTime(url, {
    ...init,
    ...(body && {
      headers: { ...init.headers, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  }).catch(() => {
    throw new NetworkError(changing);
  });
  if (response.status === 204) {
    return undefined as T;
  }
  const answer: unknown = await response.json().catch(() => null);
  if (response.ok) {
    return answer as T;
  }
  throw toApiError(response.status, answer, changing);
};

export const toApiError = (status: number, answer: unknown, changing: boolean): ApiError => {
  const {
    code = null,
    message,
    details,
  } = (answer ?? {}) as {
    code?: string;
    message?: string | string[];
    details?: Record<string, unknown>;
  };
  return new ApiError(
    status,
    code,
    errorMessageFor(status, code, [message ?? []].flat().join('. '), changing),
    details,
  );
};

/** Without a code of ours the server's own words say nothing to a person. */
export const errorMessageFor = (
  status: number,
  code: string | null,
  message = '',
  changing = true,
): string => {
  if (status >= 500 && !code) {
    return changing
      ? 'Something went wrong on our side, and we cannot tell whether this was saved. Look again before you repeat it.'
      : 'Something went wrong on our side. Wait a moment, then try again.';
  }
  return (
    message ||
    (changing
      ? 'This was refused, and we do not know why. Nothing was changed. Load the page again, then try once more.'
      : 'Something went wrong. Load the page again.')
  );
};

/** 400 is a malformed id in the address bar. */
export const isNotFound = (error: unknown): boolean =>
  statusOf(error) === 404 || statusOf(error) === 400;

export const nullIfNotFound = async <T>(answer: Promise<T>): Promise<T | null> => {
  try {
    return await answer;
  } catch (error) {
    if (isNotFound(error)) {
      return null;
    }
    throw error;
  }
};

export const authPost = (path: string, body: object = {}) =>
  api(HTTP_METHOD.POST, `/v1/auth${path}`, body);

export const UNREACHABLE = 'We could not reach Kataar. Check your connection and try again.';

/** A failed fetch has only a technical message, so it is replaced. */
export const messageOf = (error: unknown) =>
  error instanceof ApiError || error instanceof NetworkError ? error.message : UNREACHABLE;
