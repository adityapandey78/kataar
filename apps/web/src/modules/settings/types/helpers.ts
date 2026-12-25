/** A name in a sentence, which may lead somewhere. */
export interface Named {
  name: string;
  href?: string;
}

export type Sentence = (string | Named)[];

/** Something to read. In amber when someone should look into it. */
export interface Said {
  text: string;
  alert: boolean;
}

export interface WebhookErrors {
  url?: string;
  events?: string;
}
