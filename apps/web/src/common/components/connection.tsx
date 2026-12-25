import { Offline } from '@/common/components/icons';

/** Whether news of the seats still arrives by itself. The lamp sends out light as long as it does. Says nothing until that is known. */
export const Connection = ({ live }: { live: boolean | null }) => {
  if (live === null) {
    return null;
  }
  return (
    <output
      className={`flex shrink-0 items-center gap-2.5 text-[0.9375rem] font-bold ${live ? '' : 'text-alert'}`}
    >
      {/* The same box in both states, so the words stay where they are */}
      <span aria-hidden className="relative grid size-4 place-items-center">
        {live ? (
          <>
            <span className="absolute inset-0 animate-ping rounded-full bg-ink/50 [animation-duration:2.4s] motion-reduce:hidden" />
            <span className="size-2.5 rounded-full bg-ink ring-3 ring-ink/25" />
          </>
        ) : (
          <Offline className="size-4" />
        )}
      </span>
      {live ? 'Updates live' : 'Reconnecting'}
    </output>
  );
};
