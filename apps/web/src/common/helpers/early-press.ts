/**
 * The server draws our buttons, and on a slow phone it takes seconds until their code is there. A press in between would be lost, so the last
 * one is remembered. A button that only opens something, or changes a list, asks for it with `ref={answerPress}`. One that holds, pays, sends or
 * deletes must not: the person may think differently by then.
 */

/** Later than this nobody expects an answer any more, and a list that opens is in the way. */
const EXPECTED_MS = 5_000;

declare global {
  interface Window {
    lastPress?: { button: Element | null; type: string; at: number };
  }
}

/**
 * Runs in the page before all other code. It also keeps the browser from sending a form by itself: every form of ours is sent by its code, and
 * without that the browser would load the page again with everything typed in its address, a password too.
 */
export const BEFORE_THE_CODE = `for (const type of ['pointerdown', 'keydown', 'click'])
  addEventListener(type, ({ target }) => { window.lastPress = { button: target.closest?.('button'), type, at: performance.now() } }, true);
addEventListener('submit', (event) => event.preventDefault())`;

export const answerPress = (button: HTMLButtonElement | null): void => {
  const press = window.lastPress;
  if (!button || press?.button !== button || performance.now() - press.at > EXPECTED_MS) {
    return;
  }
  window.lastPress = undefined;
  if (press.type === 'click') {
    // Not while React is still at work
    setTimeout(() => button.click());
    return;
  }
  // Still under the finger. The library does not take a click whose start it has not heard, so it gets a whole one
  const thisPress = new AbortController();
  const { signal } = thisPress;
  button.addEventListener('pointerdown', () => thisPress.abort(), { signal });
  button.addEventListener(
    'click',
    (half) => {
      thisPress.abort();
      half.stopPropagation();
      button.click();
    },
    { signal },
  );
};
