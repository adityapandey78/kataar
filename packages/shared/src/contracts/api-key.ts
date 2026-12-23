export interface ApiKeyView {
  id: string;
  name: string | null;
  /** The first letters of the key, to tell it from others. */
  start: string | null;
  lastRequest: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
}

export interface ApiKeyList {
  data: ApiKeyView[];
}

export interface NewApiKey {
  id: string;
  name: string | null;
  /** The whole secret. Only its hash is kept, so it is never shown again. */
  key: string;
  start: string | null;
  createdAt: Date;
}
