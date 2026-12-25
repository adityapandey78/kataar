import type { CheckNeeded } from '@kataar/shared';
import { checkBlocked, checkFailed } from '@/common/helpers/check';
import { loadScript } from '@/common/helpers/load-script';

/** For the script and an unseen check together. A person who is asked something may take their time. */
const GIVE_UP_MS = 20_000;

interface Turnstile {
  render(container: HTMLElement, options: Record<string, unknown>): string | undefined;
  remove(widgetId: string): void;
}

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

/**
 * Cloudflare's check, in `container`. Most people never see it; `onAsk` is called when it wants something of this one. The container
 * has to be laid out from the start, since the check measures itself. `signal` takes it away again.
 */
export const solveTurnstile = async (
  { siteKey, script }: CheckNeeded,
  container: HTMLElement,
  onAsk: () => void,
  signal: AbortSignal,
): Promise<string> => {
  let widget: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const fail = () => reject(checkFailed());
      timer = setTimeout(
        () => reject(window.turnstile ? checkFailed() : checkBlocked()),
        GIVE_UP_MS,
      );
      signal.addEventListener('abort', fail);
      const render = () => {
        if (signal.aborted) {
          return;
        }
        // Loaded, and still nothing there: something else has answered in its place
        if (!window.turnstile) {
          return reject(checkBlocked());
        }
        widget = window.turnstile.render(container, {
          sitekey: siteKey,
          appearance: 'interaction-only',
          size: 'flexible',
          theme: 'dark',
          language: 'en',
          retry: 'never',
          'refresh-expired': 'never',
          'refresh-timeout': 'never',
          callback: resolve,
          'before-interactive-callback': () => {
            clearTimeout(timer);
            onAsk();
          },
          'error-callback': () => {
            fail();
            return true; // or it writes the error to the console as well
          },
          'timeout-callback': fail,
          'unsupported-callback': () => reject(checkBlocked()),
        });
      };
      const loaded = window.turnstile ? Promise.resolve() : loadScript(script);
      loaded.then(render).catch(() => reject(checkBlocked()));
    });
  } finally {
    clearTimeout(timer);
    if (widget) {
      window.turnstile?.remove(widget);
    }
  }
};
