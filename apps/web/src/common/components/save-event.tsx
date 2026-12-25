'use client';
import { Heart, HeartFull } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { WISH_LIST } from '@/common/constants/progress';
import { useWish } from '@/common/hooks/use-wishes';

interface Props {
  event: { id: string; name: string };
  /** Whose sign-in page asks somebody who is signed out. Null: our own. */
  storeSlug?: string | null;
  /** While a crowd waits on this page. */
  quiet?: boolean;
}

const labelOf = (on: boolean, name: string) =>
  on ? `Saved: ${name}. Take it off your list` : `Save: ${name}`;
const Sign = ({ on }: { on: boolean }) =>
  on ? <HeartFull className="size-5 text-rani" /> : <Heart />;

/** Keeps an event for later, under My tickets. */
export const SaveEvent = ({ event, storeSlug = null, quiet }: Props) => {
  const { on, busy, check, press } = useWish(WISH_LIST.SAVED, event, { storeSlug, quiet });
  return (
    <>
      <TextButton aria-label={labelOf(on, event.name)} busy={busy} onClick={press}>
        <Sign on={on} />
        {on ? 'Saved' : 'Save'}
      </TextButton>
      {check}
    </>
  );
};

/** The same on the corner of a poster: beside the link of the card and not in it, so that pressing it opens nothing. */
export const SaveOnPoster = ({
  event,
  className,
}: Pick<Props, 'event'> & { className: string }) => {
  const { on, busy, check, press } = useWish(WISH_LIST.SAVED, event, { storeSlug: null });
  return (
    <>
      <button
        type="button"
        aria-label={labelOf(on, event.name)}
        data-name={on ? 'Saved' : 'Save'}
        aria-busy={busy || undefined}
        onClick={busy ? undefined : press}
        className={`absolute top-0 grid size-11 place-items-center ${className}`}
      >
        <span className="grid size-8 place-items-center rounded-[3px] bg-canvas/75">
          <Sign on={on} />
        </span>
      </button>
      {check}
    </>
  );
};
