/** The same as `light` in globals.css. */
const SHIMMER_MS = 2_600;
const CROSSING_MS = 900;

const LIGHT_ANIMATION = 'light';

/** One light across all blank parts; without it they all glow at the same moment. */
export const syncBlankShimmer = (): (() => void) => {
  const handleStart = ({ animationName, target }: AnimationEvent) => {
    if (animationName === LIGHT_ANIMATION && target instanceof Element) {
      target.getAnimations().forEach(synchronize);
    }
  };
  document.getAnimations().forEach(synchronize);
  document.addEventListener('animationstart', handleStart);
  return () => document.removeEventListener('animationstart', handleStart);
};

const synchronize = (animation: Animation) => {
  if (
    !(animation instanceof CSSAnimation) ||
    animation.animationName !== LIGHT_ANIMATION ||
    !(animation.effect instanceof KeyframeEffect)
  ) {
    return;
  }
  const box = animation.effect.target?.getBoundingClientRect();
  // A tab that was opened in the background has no width yet, and a time that is no number would break the page
  if (box && window.innerWidth) {
    const shareOfWidth = (box.left + box.top * 0.3) / window.innerWidth;
    animation.startTime = shareOfWidth * CROSSING_MS - 2 * SHIMMER_MS;
  }
};
