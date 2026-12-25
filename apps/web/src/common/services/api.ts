import { HTTP_METHOD, type HttpMethod } from '@kataar/shared';

/** Works in the browser and while rendering on the server; layout.tsx hands the server's value to the browser. */
export const apiUrl =
  (typeof document === 'undefined'
    ? process.env.API_URL
    : document.documentElement.dataset.apiUrl) ?? 'http://localhost:4100';

/** An error the API answered with. `code` is stable; `message` is written for people. */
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

/** Nobody answered. After a change that is not a no: it may have happened. */
export class NoAnswer extends Error {
  constructor(changing: boolean) {
    super(
      changing
        ? 'No answer came, so we cannot tell whether this was saved. Check your connection, then look again before you repeat it.'
        : UNREACHABLE,
    );
    this.name = 'NoAnswer';
  }
}

/** Neither a yes nor a no. The auth client says 0, or nothing, when it reached nobody. */
export const isUnanswered = (failure: unknown): boolean =>
  !(failure instanceof ApiError) ||
  failure.status === 0 ||
  (failure.status >= 500 && !failure.code);

/** The API said no, and will say so again. An outage, or too many requests, is worth another try. */
export const isRefusal = (failure: unknown): failure is ApiError =>
  failure instanceof ApiError && failure.status < 500 && failure.status !== 429;

/** Long enough for a bad connection. After that it is better to say so than to go on loading. */
const GIVE_UP_MS = 20_000;

/** A question that hangs is given up, so that a page can offer to ask again. A change is not: nobody would know whether it happened. */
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

/** Calls the API as whoever is signed in. */
export const api = <T>(
  method: HttpMethod,
  path: string,
  body?: object,
  headers: Record<string, string> = {},
): Promise<T> => request<T>(apiUrl + path, { method, credentials: 'include', headers }, body);

/** Calls one of our services. They all answer errors in the same shape. */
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
    throw new NoAnswer(changing);
  });
  if (response.status === 204) {
    return undefined as T;
  }
  const answer: unknown = await response.json().catch(() => null);
  if (response.ok) {
    return answer as T;
  }
  throw refusal(response.status, answer, changing);
};

/** `answer` is what came with it, which may be nothing at all. */
export const refusal = (status: number, answer: unknown, changing: boolean): ApiError => {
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
    inWords(status, code, [message ?? []].flat().join('. '), changing),
    details,
  );
};

/** An error without a code of ours was not foreseen, and the server's own words for it say nothing to a person. */
export const inWords = (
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

/** Null when there is no such thing here. 400 is a malformed id in the address bar. */
export const orNull = async <T>(answer: Promise<T>): Promise<T | null> => {
  try {
    return await answer;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) {
      return null;
    }
    throw error;
  }
};

/** Changes something through the API's sign-in, account and team routes. */
export const authPost = (path: string, body: object = {}) =>
  api(HTTP_METHOD.POST, `/v1/auth${path}`, body);

export const UNREACHABLE = 'We could not reach Kataar. Check your connection and try again.';

/** What to tell the person. A failed fetch has only a technical message, so it is replaced. */
export const messageOf = (error: unknown) =>
  error instanceof ApiError || error instanceof NoAnswer ? error.message : UNREACHABLE;
