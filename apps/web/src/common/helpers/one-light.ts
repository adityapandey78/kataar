/** The same as `light` in globals.css. */
const PASS_MS = 2_600;
/** How long the light takes from the left edge of the window to the right one. */
const CROSSING_MS = 900;

/** Its name in the style sheet. */
const LIGHT_ANIMATION = 'light';

/**
 * One slow light for every blank part of the page, whenever each of them came: all of them go by the page's own clock, and each takes its
 * turn by where it stands. Without it they still glow, only all at the same moment.
 */
export const keepOneLight = (): (() => void) => {
  const onStart = ({ animationName, target }: AnimationEvent) => {
    if (animationName === LIGHT_ANIMATION && target instanceof Element) {
      target.getAnimations().forEach(inStep);
    }
  };
  document.getAnimations().forEach(inStep);
  document.addEventListener('animationstart', onStart);
  return () => document.removeEventListener('animationstart', onStart);
};

const inStep = (animation: Animation) => {
  if (
    !(animation instanceof CSSAnimation) ||
    animation.animationName !== LIGHT_ANIMATION ||
    !(animation.effect instanceof KeyframeEffect)
  ) {
    return;
  }
  const place = animation.effect.target?.getBoundingClientRect();
  // A tab that was opened in the background has no width yet, and a time that is no number would break the page
  if (place && window.innerWidth) {
    animation.startTime =
      ((place.left + place.top * 0.3) / window.innerWidth) * CROSSING_MS - 2 * PASS_MS;
  }
};
