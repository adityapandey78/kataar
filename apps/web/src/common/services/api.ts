/** Works in the browser and while rendering on the server; layout.tsx hands the server's value to the browser. */
export const apiUrl =
  (typeof document === 'undefined' ? process.env.API_URL : document.documentElement.dataset.apiUrl) ?? 'http://localhost:4100';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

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

/** Calls the API as whoever is signed in. */
export const api = <T>(method: Method, path: string, body?: object, headers: Record<string, string> = {}): Promise<T> => request<T>(apiUrl + path, { method, credentials: 'include', headers }, body);

/** Calls one of our services. They all answer errors in the same shape. */
export async function request<T>(url: string, init: Omit<RequestInit, 'body'>, body?: object): Promise<T> {
  const response = await fetch(url, { ...init, ...(body && { headers: { ...init.headers, 'content-type': 'application/json' }, body: JSON.stringify(body) }) });
  if (response.status === 204) return undefined as T;
  const answer: unknown = await response.json().catch(() => null);
  if (response.ok) return answer as T;
  const { code = null, message, details } = (answer ?? {}) as { code?: string; message?: string | string[]; details?: Record<string, unknown> };
  throw new ApiError(response.status, code, [message ?? 'Something went wrong. Try again.'].flat().join('. '), details);
}

/** Null when there is no such thing here. 400 is a malformed id in the address bar. */
export async function orNull<T>(answer: Promise<T>): Promise<T | null> {
  try {
    return await answer;
  } catch (error) {
    if (error instanceof ApiError && (error.status === 404 || error.status === 400)) return null;
    throw error;
  }
}

/** Changes something through the API's sign-in, account and team routes. */
export const authPost = (path: string, body: object = {}) => api('POST', `/v1/auth${path}`, body);

/** What to tell the person. A failed fetch has only a technical message, so it is replaced. */
export const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : 'We could not reach Kataar. Check your connection and try again.');
