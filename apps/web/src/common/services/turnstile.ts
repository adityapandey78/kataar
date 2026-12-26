import type { CheckNeeded } from '@kataar/shared';
import { checkBlockedError, checkFailedError } from '@/common/helpers/bot-check';
import { loadScript } from '@/common/helpers/load-script';
import type { Turnstile } from '@/common/types/services';

/** For the script and an unseen check together. A person who is asked something may take their time. */
const GIVE_UP_MS = 20_000;

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

/** The container has to be laid out from the start, since the check measures itself. */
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
      const fail = () => reject(checkFailedError());
      timer = setTimeout(
        () => reject(window.turnstile ? checkFailedError() : checkBlockedError()),
        GIVE_UP_MS,
      );
      signal.addEventListener('abort', fail);
      const render = () => {
        if (signal.aborted) {
          return;
        }
        // Loaded, and still nothing there: something else has answered in its place
        if (!window.turnstile) {
          return reject(checkBlockedError());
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
          'unsupported-callback': () => reject(checkBlockedError()),
        });
      };
      const scriptLoaded = window.turnstile ? Promise.resolve() : loadScript(script);
      scriptLoaded.then(render).catch(() => reject(checkBlockedError()));
    });
  } finally {
    clearTimeout(timer);
    if (widget) {
      window.turnstile?.remove(widget);
    }
  }
};
