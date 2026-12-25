import { Poster } from '@/common/components/poster';

/** Events that never were: every pattern we print, each in another ink. */
const SHOWS = ['next-25', 'next-87', 'next-78', 'next-62', 'next-676', 'next-94', 'next-47'];
/** The flower and the drum: in the white square of an entry code nothing may look like a code. */
const ROUND = ['next-33', 'next-79'];

interface Props {
  /** The event that is waited for: only its own pattern passes, in the grey of a ticket that is not paid for yet. */
  of?: string;
  /** In black, for the white square of an entry code. */
  code?: boolean;
}

/** Kataar at work: the next shows pass behind a window in the shape of a ticket. One on a screen, in the middle, and nothing else moves. */
export const Loader = ({ of, code = false }: Props) => {
  const shows = showsFor(of, code);
  return (
    <span aria-hidden className="loader" data-unpaid={of && ''} data-code={code || undefined}>
      <span className="loader-reel" data-shows={shows.length}>
        {/* The first one again at the end, so that nothing jumps when it starts over */}
        {[...shows, shows[0]!].map((seed, place) => (
          <Poster key={place} strip seed={seed} />
        ))}
      </span>
    </span>
  );
};

const showsFor = (of: string | undefined, code: boolean): string[] => {
  if (of) {
    return [of];
  }
  return code ? ROUND : SHOWS;
};
