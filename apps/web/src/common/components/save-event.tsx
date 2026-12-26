'use client';
import { Heart, HeartFull } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { WISH_LIST } from '@/common/constants/progress';
import { useWish } from '@/common/hooks/use-wishes';
import type { SaveEventProps } from '@/common/types/components';

const saveLabel = (isSaved: boolean, name: string) =>
  isSaved ? `Saved: ${name}. Take it off your list` : `Save: ${name}`;
const SaveIcon = ({ isSaved }: { isSaved: boolean }) =>
  isSaved ? <HeartFull className="size-5 text-rani" /> : <Heart />;

export const SaveEvent = ({ event, storeSlug = null, isQuiet }: SaveEventProps) => {
  const {
    isOn: isSaved,
    busy,
    check,
    toggle,
  } = useWish(WISH_LIST.SAVED, event, {
    storeSlug,
    isQuiet,
  });
  return (
    <>
      <TextButton aria-label={saveLabel(isSaved, event.name)} busy={busy} onClick={toggle}>
        <SaveIcon isSaved={isSaved} />
        {isSaved ? 'Saved' : 'Save'}
      </TextButton>
      {check}
    </>
  );
};

/** Beside the link of the card and not in it, so that pressing it opens nothing. */
export const SaveOnPoster = ({
  event,
  className,
}: Pick<SaveEventProps, 'event'> & { className: string }) => {
  const {
    isOn: isSaved,
    busy,
    check,
    toggle,
  } = useWish(WISH_LIST.SAVED, event, { storeSlug: null });
  return (
    <>
      <button
        type="button"
        aria-label={saveLabel(isSaved, event.name)}
        data-name={isSaved ? 'Saved' : 'Save'}
        aria-busy={busy || undefined}
        onClick={busy ? undefined : toggle}
        className={`absolute top-0 grid size-11 place-items-center ${className}`}
      >
        <span className="grid size-8 place-items-center rounded-[3px] bg-canvas/75">
          <SaveIcon isSaved={isSaved} />
        </span>
      </button>
      {check}
    </>
  );
};
