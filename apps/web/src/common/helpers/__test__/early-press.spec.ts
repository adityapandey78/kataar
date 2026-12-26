import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { replayEarlyPress, EARLY_PRESS_SCRIPT } from '@/common/helpers/early-press';

/** What the page hears and does with a button, before and after its code. */
class FakeButton extends EventTarget {
  opened = 0;
  closest = () => this;
  click = () => void this.dispatchEvent(new Event('click'));
  /** Its code is here. */
  ready() {
    replayEarlyPress(this as unknown as HTMLButtonElement);
    // React listens further up, and does not hear a click that was stopped here
    this.addEventListener(
      'click',
      ({ cancelBubble }) => void (this.opened += cancelBubble ? 0 : 1),
    );
  }
}
let page: EventTarget & { lastPress?: unknown };
/** The page hears it first, and then the button. */
const hears = (button: FakeButton, ...types: string[]) => {
  for (const type of types) {
    page.dispatchEvent(Object.defineProperty(new Event(type), 'target', { value: button }));
    button.dispatchEvent(new Event(type));
  }
};
const press = (button: FakeButton) => hears(button, 'pointerdown', 'click');

beforeEach(() => {
  vi.useFakeTimers();
  page = new EventTarget();
  vi.stubGlobal('window', page);
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  // oxlint-disable-next-line no-implied-eval, typescript/no-implied-eval -- as the page runs it
  new Function(EARLY_PRESS_SCRIPT)();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('does a press once when the button can answer', () => {
  const button = new FakeButton();
  press(button);
  press(button);
  vi.advanceTimersByTime(4_000);
  button.ready();
  vi.runAllTimers();
  expect(button.opened).toBe(1);
});

it('leaves a button alone that is pressed when it can answer', () => {
  const button = new FakeButton();
  button.ready();
  press(button);
  vi.runAllTimers();
  expect(button.opened).toBe(1);
});

it('forgets a press when something else was pressed since, and after a few seconds', () => {
  const [first, second, third] = [new FakeButton(), new FakeButton(), new FakeButton()];
  press(first);
  press(second);
  first.ready();
  vi.runAllTimers();
  expect(first.opened).toBe(0);

  press(third);
  vi.advanceTimersByTime(5_001);
  third.ready();
  vi.runAllTimers();
  expect(third.opened).toBe(0);
});

it('does a press once that began before the button could answer and ended after', () => {
  const button = new FakeButton();
  hears(button, 'pointerdown');
  button.ready();
  vi.runAllTimers();
  expect(button.opened).toBe(0);
  hears(button, 'click');
  expect(button.opened).toBe(1);
});

it('does not open for a finger that only scrolled, nor get in the way of the next press', () => {
  const button = new FakeButton();
  hears(button, 'pointerdown');
  button.ready();
  const clicks = vi.spyOn(button, 'click');
  press(button);
  vi.runAllTimers();
  expect(clicks).not.toHaveBeenCalled();
  expect(button.opened).toBe(1);
});
