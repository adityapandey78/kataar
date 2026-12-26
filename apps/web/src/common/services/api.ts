import axios, { type AxiosError, type AxiosRequestConfig, type CreateAxiosDefaults } from 'axios';
import { HTTP_METHOD, IDEMPOTENCY_ERROR } from '@kataar/shared';
import { IS_DEMO } from '@/common/constants/demo';
import { logFailure } from '@/common/helpers/log-failure';

const readApiUrl = (): string | undefined => {
  if (typeof document === 'undefined') {
    return process.env.API_URL;
  }
  return IS_DEMO ? window.location.origin : document.documentElement.dataset.apiUrl;
};

/** Works in the browser and while rendering on the server; layout.tsx hands the server's value to the browser. */
export const apiUrl = readApiUrl() ?? 'http://localhost:4100';

/** `code` is stable; `message` is written for people. `request` is for the console, and never says what was sent: that may be a password. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    message: string,
    readonly details: Record<string, unknown> = {},
    readonly request = '',
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

/** After a change that is not a no: it may have happened. */
export class NetworkError extends Error {
  constructor(
    changing: boolean,
    readonly request = '',
  ) {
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
export const GIVE_UP_MS = 20_000;

/** Null for an answer that is empty or cannot be read. A file is left as it is. */
const readJson = (answer: unknown): unknown => {
  if (typeof answer !== 'string') {
    return answer;
  }
  try {
    return JSON.parse(answer);
  } catch {
    return null;
  }
};

/** Throws what our own code understands, and puts it into the console. */
const throwFailure = async ({ config, response, message }: AxiosError): Promise<never> => {
  const method = (config?.method ?? 'get').toUpperCase();
  const isQuestion = method === HTTP_METHOD.GET;
  // What somebody searched for stands behind the question mark
  const request = `${method} ${config?.url?.split('?')[0]}`;
  if (!response) {
    const failure = new NetworkError(!isQuestion, `${request}: ${message}`);
    logFailure(failure);
    throw failure;
  }
  const { status, data } = response;
  // Whoever asks for a file gets the refusal as a file too
  const answer = data instanceof Blob ? readJson(await data.text()) : data;
  const failure = toApiError(status, answer, !isQuestion, request);
  // That nobody is signed in, or that nothing is there, is an answer to a question
  if (!isQuestion || !(status === 401 || status === 404)) {
    logFailure(failure);
  }
  throw failure;
};

/** A call gives the answer itself, or throws an `ApiError` or a `NetworkError`. */
export const createClient = (defaults: CreateAxiosDefaults = {}) => {
  const client = axios.create({
    ...defaults,
    // The same in the browser and on the server, and the only one that can send something to its end after the page is left
    adapter: 'fetch',
    // axios would say its own name, and Safari and Firefox would first ask the API whether they may
    headers: { 'User-Agent': false },
    transformResponse: readJson,
  });
  client.interceptors.response.use(undefined, throwFailure);
  return {
    get: async <T>(path: string, config?: AxiosRequestConfig): Promise<T> =>
      (await client.get<T>(path, { timeout: GIVE_UP_MS, ...config })).data,
    // A change has no time limit: nobody would know whether it happened. And without a body axios would call it a form
    post: async <T>(path: string, body: object = {}, config?: AxiosRequestConfig): Promise<T> =>
      (await client.post<T>(path, body, config)).data,
    put: async <T>(path: string, body: object = {}, config?: AxiosRequestConfig): Promise<T> =>
      (await client.put<T>(path, body, config)).data,
    patch: async <T>(path: string, body: object = {}, config?: AxiosRequestConfig): Promise<T> =>
      (await client.patch<T>(path, body, config)).data,
    delete: async <T>(path: string, config?: AxiosRequestConfig): Promise<T> =>
      (await client.delete<T>(path, config)).data,
  };
};

export const api = createClient({ baseURL: apiUrl, withCredentials: true });

const toApiError = (
  status: number,
  answer: unknown,
  changing: boolean,
  request: string,
): ApiError => {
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
    request,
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

export const authPost = (path: string, body: object = {}) => api.post(`/v1/auth${path}`, body);

export const UNREACHABLE = 'We could not reach Kataar. Check your connection and try again.';

/** A failed fetch has only a technical message, so it is replaced. */
export const messageOf = (error: unknown) =>
  error instanceof ApiError || error instanceof NetworkError ? error.message : UNREACHABLE;
