import type { CSSProperties } from 'react';
import { EVENT_CATEGORY } from '@kataar/shared';
import {
  buildStrokes,
  FIELD_HEIGHT,
  getDrawingWidth,
  STROKE_COUNT,
  STROKE_WIDTH,
} from '@/modules/explore/helpers/drawing';
import type { CategoryDrawingProps } from '@/modules/explore/types/components';
import type { DrawnCategory } from '@/modules/explore/types/helpers';

/** Never beside a count: there the strokes stand for people. */
export const CategoryDrawing = ({ category, isWaiting }: CategoryDrawingProps) => {
  if (category === EVENT_CATEGORY.OTHER) {
    return null;
  }
  return (
    <div aria-hidden data-waiting={isWaiting || undefined} className="explore-drawing mb-5 lg:mb-7">
      <Drawing category={category} strokeCount={STROKE_COUNT.phone} className="h-13 sm:hidden" />
      <Drawing category={category} strokeCount={STROKE_COUNT.wide} className="h-18 max-sm:hidden" />
    </div>
  );
};

const Drawing = ({
  category,
  strokeCount,
  className,
}: {
  category: DrawnCategory;
  strokeCount: number;
  className: string;
}) => (
  <svg
    viewBox={`0 0 ${getDrawingWidth(strokeCount)} ${FIELD_HEIGHT}`}
    preserveAspectRatio="none"
    fill="currentColor"
    className={`w-full ${className}`}
  >
    {buildStrokes(category, strokeCount).map(
      ({ x, top, height, originY, delayMs, initialScale }) => (
        <rect
          key={`${x} ${top}`}
          x={x}
          y={top}
          width={STROKE_WIDTH}
          height={height}
          data-there={initialScale !== undefined || undefined}
          style={
            {
              transformOrigin: `0 ${originY}px`,
              animationDelay: `${delayMs}ms`,
              '--from': initialScale,
            } as CSSProperties
          }
        />
      ),
    )}
  </svg>
);
