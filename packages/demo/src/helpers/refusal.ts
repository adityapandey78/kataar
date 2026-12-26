import { DEMO_ERROR, NEEDS_SERVER } from '../constants/demo.ts';

/** Sent the way the API sends a no: a code for the page, and words for a person. */
export class Refusal extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'Refusal';
    this.status = status;
    this.code = code;
  }
}

export const notThere = () => new Refusal(404, DEMO_ERROR.NOT_FOUND, 'There is nothing here');
export const needsServer = () => new Refusal(422, DEMO_ERROR.NEEDS_SERVER, NEEDS_SERVER);

export const found = <T>(value: T | null | undefined): T => {
  if (value === null || value === undefined) {
    throw notThere();
  }
  return value;
};
