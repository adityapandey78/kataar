import { setTimeout as sleep } from 'node:timers/promises';
import { CHECK_HEADER, SHIELD_ERROR } from '@kataar/shared';
import { forgetSolvedChecks } from '../../api/test/fakes/local-database.ts';
import { solvedCheck } from '../../api/test/fakes/turnstile.ts';

export const MAIL_URL = 'http://localhost:8030';
/** Only ever exists in a local database, so it can be printed and put in the page. */
export const PASSWORD = 'house-lights-on';

export const until = async (works: () => Promise<boolean>): Promise<void> => {
  while (!(await works().catch(() => false))) {
    await sleep(500);
  }
};

export class Person {
  readonly name: string;
  /** Addresses ending in .test receive nothing outside Mailpit. */
  readonly email: string;
  private cookie = '';

  constructor(name: string, email: string) {
    this.name = name;
    this.email = email;
  }

  async call<T>(path: string, data?: object, method = data ? 'POST' : 'GET'): Promise<T> {
    const response = await fetch(process.env.API_URL + path, {
      method,
      headers: {
        origin: process.env.WEB_URL!,
        cookie: this.cookie,
        [CHECK_HEADER]: solvedCheck(),
        ...(data && { 'content-type': 'application/json' }),
      },
      ...(data && { body: JSON.stringify(data) }),
    });
    if (response.status === 429) {
      await sleep(
        1000 *
          Number(response.headers.get('x-retry-after') ?? response.headers.get('retry-after') ?? 5),
      );
      return this.call(path, data, method);
    }
    if (!response.ok) {
      const answer = await response.text();
      if (answer.includes(SHIELD_ERROR.CHECK_FAILED)) {
        await forgetSolvedChecks();
        return this.call(path, data, method);
      }
      throw new Error(`${method} ${path} answered ${response.status}: ${answer}`);
    }
    const set = response.headers.getSetCookie().map((value) => value.split(';')[0]);
    if (set.length > 0) {
      this.cookie = set.join('; ');
    }
    return (await response.json().catch(() => null)) as T;
  }

  /** Creates the account the first time. */
  async signIn(): Promise<this> {
    const { email } = this;
    const code = this.nextMail(/\b\d{8}\b/);
    await this.call('/v1/auth/email-otp/send-verification-otp', { email, type: 'sign-in' });
    const { user } = await this.call<{ user: { name: string } }>('/v1/auth/sign-in/email-otp', {
      email,
      otp: await code(),
    });
    if (this.name && user.name !== this.name) {
      await this.call('/v1/auth/update-user', { name: this.name });
    }
    return this;
  }

  /** Ends the session, like every reset. */
  async setPassword(): Promise<void> {
    const token = this.nextMail(/(?<=#token=)\S+/);
    await this.call('/v1/auth/request-password-reset', { email: this.email });
    await this.call('/v1/auth/reset-password', { token: await token(), newPassword: PASSWORD });
  }

  /** Call it before asking for the mail: an earlier code or link must not be taken for the new one. */
  private nextMail(what: RegExp): () => Promise<string> {
    const since = Date.now();
    return async () => {
      let found: string | undefined;
      await until(async () => {
        const { messages } = (await (
          await fetch(`${MAIL_URL}/api/v1/search?query=to:${this.email}`)
        ).json()) as { messages: { ID: string; Created: string }[] };
        for (const { ID } of messages.filter(
          ({ Created }) => Date.parse(Created) >= since - 1000,
        )) {
          const { Text } = (await (await fetch(`${MAIL_URL}/api/v1/message/${ID}`)).json()) as {
            Text: string;
          };
          found ??= what.exec(Text)?.[0];
        }
        return found !== undefined;
      });
      return found!;
    };
  }
}
