import { Poster } from '@/common/components/poster';
import type { LoaderProps } from '@/common/types/components';

const ALL_PATTERNS = ['next-25', 'next-87', 'next-78', 'next-62', 'next-676', 'next-94', 'next-47'];
/** In the white square of an entry code nothing may look like a code. */
const ROUND_PATTERNS = ['next-33', 'next-79'];

export const Loader = ({ eventId, onEntryCode = false }: LoaderProps) => {
  const seeds = findPosterSeeds(eventId, onEntryCode);
  return (
    <span
      aria-hidden
      className="loader"
      data-unpaid={eventId && ''}
      data-code={onEntryCode || undefined}
    >
      <span className="loader-reel" data-shows={seeds.length}>
        {/* The first one again at the end, so that nothing jumps when it starts over */}
        {[...seeds, seeds[0]!].map((seed, place) => (
          <Poster key={place} strip seed={seed} />
        ))}
      </span>
    </span>
  );
};

const findPosterSeeds = (eventId: string | undefined, onEntryCode: boolean): string[] => {
  if (eventId) {
    return [eventId];
  }
  return onEntryCode ? ROUND_PATTERNS : ALL_PATTERNS;
};
