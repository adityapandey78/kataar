import type { CSSProperties } from 'react';
import { EVENT_CATEGORY, type EventCategory } from '@kataar/shared';
import {
  type DrawnCategory,
  FIELD,
  STROKE,
  STROKES,
  strokesOf,
  widthOf,
} from '@/modules/explore/helpers/drawing';

interface Props {
  category: EventCategory;
  /** The page that brings the events replaces this one, and only there it moves. */
  waiting: boolean;
}

/** The queue in the shape of what this list is about. Never beside a count: there the strokes stand for people. */
export const CategoryDrawing = ({ category, waiting }: Props) => {
  if (category === EVENT_CATEGORY.OTHER) {
    return null;
  }
  return (
    <div aria-hidden data-waiting={waiting || undefined} className="explore-drawing mb-5 lg:mb-7">
      <Drawing category={category} count={STROKES.phone} className="h-13 sm:hidden" />
      <Drawing category={category} count={STROKES.wide} className="h-18 max-sm:hidden" />
    </div>
  );
};

const Drawing = ({
  category,
  count,
  className,
}: {
  category: DrawnCategory;
  count: number;
  className: string;
}) => (
  <svg
    viewBox={`0 0 ${widthOf(count)} ${FIELD}`}
    preserveAspectRatio="none"
    fill="currentColor"
    className={`w-full ${className}`}
  >
    {strokesOf(category, count).map(({ x, top, height, origin, delay, from }) => (
      <rect
        key={`${x} ${top}`}
        x={x}
        y={top}
        width={STROKE}
        height={height}
        data-there={from !== undefined || undefined}
        style={
          {
            transformOrigin: `0 ${origin}px`,
            animationDelay: `${delay}ms`,
            '--from': from,
          } as CSSProperties
        }
      />
    ))}
  </svg>
);
