import { randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

export const FAKE_TURNSTILE = { siteKey: 'site_key_fake', secretKey: 'secret_key_fake' };

/** What a browser sends once it has solved the check. */
export const solvedCheck = () => `solved-${randomUUID()}`;

type Trouble =
  'silent' | 'broken' | 'not json' | 'blocked' | 'limited' | { 'error-codes': readonly string[] };

/**
 * A local stand-in for Cloudflare Turnstile: the script for the browser, and `siteverify` with its documented requests and answers.
 * Written in erasable TypeScript only, so Node can also run it directly (browser tests, `pnpm demo`).
 */
export class FakeTurnstile {
  url = '';
  /** The tokens Kataar asked about. */
  readonly asked: string[] = [];
  /** How the next questions go wrong. */
  trouble: Trouble | null = null;
  /** Only the question about this token goes wrong. */
  troubleFor: string | null = null;

  private readonly server: Server = createServer(
    (request, response) => void this.answer(request, response),
  );

  static async start(): Promise<FakeTurnstile> {
    const fake = new FakeTurnstile();
    await new Promise<void>((resolve) => fake.server.listen(0, '127.0.0.1', resolve));
    fake.url = `http://127.0.0.1:${(fake.server.address() as AddressInfo).port}`;
    return fake;
  }

  async close(): Promise<void> {
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }

  /** What goes into the API's environment. */
  get env() {
    return {
      TURNSTILE_API_URL: this.url,
      TURNSTILE_SITE_KEY: FAKE_TURNSTILE.siteKey,
      TURNSTILE_SECRET_KEY: FAKE_TURNSTILE.secretKey,
    };
  }

  private async answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    if (request.url?.startsWith('/api.js')) {
      response.writeHead(200, { 'content-type': 'text/javascript' }).end(SCRIPT);
      return;
    }
    let body = '';
    for await (const chunk of request) {
      body += String(chunk);
    }
    if (request.url !== '/siteverify' || request.method !== 'POST') {
      return void response.writeHead(404).end();
    }
    const { secret, response: token } = JSON.parse(body) as { secret?: string; response?: string };
    this.asked.push(token ?? '');
    const send = (answer: object) =>
      void response
        .writeHead(200, { 'content-type': 'application/json' })
        .end(JSON.stringify(answer));
    const trouble = this.troubleFor === null || this.troubleFor === token ? this.trouble : null;
    if (typeof trouble === 'object' && trouble) {
      return send({ success: false, ...trouble });
    }
    switch (trouble) {
      case 'silent':
        return;
      case 'broken':
        return void response.writeHead(503).end();
      case 'blocked':
        return void response
          .writeHead(403, { 'content-type': 'text/html' })
          .end('<h1>Sorry, you have been blocked</h1>');
      case 'limited':
        return void response.writeHead(429).end();
      case 'not json':
        return void response.writeHead(200, { 'content-type': 'text/html' }).end('<h1>Moved</h1>');
    }
    if (secret !== FAKE_TURNSTILE.secretKey) {
      return send({ success: false, 'error-codes': ['invalid-input-secret'] });
    }
    if (!token?.startsWith('solved-')) {
      return send({ success: false, 'error-codes': ['invalid-input-response'] });
    }
    // Cloudflare notices a second use only after some seconds. This one never does, which is the harder case for us
    send({
      success: true,
      'error-codes': [],
      challenge_ts: new Date().toISOString(),
      hostname: 'localhost',
    });
  }
}

/** Passes everybody unseen, unless a test sets `window.fakeCheck` to `asks` (a press is needed) or `fails`. */
const SCRIPT = `
  window.turnstile = {
    render(container, options) {
      const solve = () => options.callback('solved-' + crypto.randomUUID());
      switch (window.fakeCheck) {
        case 'fails':
          setTimeout(() => options['error-callback']('300010'));
          break;
        case 'asks': {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = 'Verify you are human';
          button.style.cssText = 'padding: 1rem; border: 1px solid; width: 100%';
          button.onclick = solve;
          container.append(button);
          setTimeout(() => options['before-interactive-callback']());
          break;
        }
        default:
          setTimeout(solve);
      }
      return 'widget';
    },
    remove() {},
  };`;
