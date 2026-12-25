import type { EventCategory } from '@kataar/shared';
import { type DrawnCategory, drawingOf, FIELD, STROKES, widthOf } from '@/modules/explore/helpers/drawing';

/** The queue in the shape of what this list is about. Never beside a count: there the strokes stand for people. */
export function CategoryDrawing({ category }: { category: EventCategory }) {
  if (category === 'other') return null;
  return (
    <div aria-hidden className="rise mb-5 lg:mb-7">
      <Drawing category={category} count={STROKES.phone} className="h-13 sm:hidden" />
      <Drawing category={category} count={STROKES.wide} className="h-18 max-sm:hidden" />
    </div>
  );
}

const Drawing = ({ category, count, className }: { category: DrawnCategory; count: number; className: string }) => (
  <svg viewBox={`0 0 ${widthOf(count)} ${FIELD}`} preserveAspectRatio="none" className={`w-full ${className}`}>
    <path d={drawingOf(category, count)} fill="currentColor" />
  </svg>
);
