import { TICKET_CODE_SECONDS } from '@kataar/shared';
import { Queue } from '@/common/components/queue';
import { EntryCode } from '@/common/components/ticket';
import { Loading } from '@/common/components/waiting';
import { LOADER_BOX } from '@/common/constants/looks';
import type { CurrentCode } from '@/modules/tickets/types/hooks';

export const LiveEntryCode = ({ code: { qr, secondsLeft, error } }: { code: CurrentCode }) => {
  if (error) {
    return (
      <div
        role="alert"
        className="mt-4 grid aspect-square place-items-center rounded bg-white p-8 text-center text-lg leading-snug font-semibold text-black"
      >
        {error}
      </div>
    );
  }
  return (
    <>
      <div className="relative mt-4 aspect-square rounded bg-white text-black">
        {qr ? (
          <EntryCode qr={qr} label="Entry code" className="size-full" />
        ) : (
          <Loading what="your code" box={LOADER_BOX.CODE} />
        )}
      </div>
      {qr && (
        <div className="mt-4">
          <Queue total={TICKET_CODE_SECONDS} left={secondsLeft} className="!h-3.5" />
          <p className="figures mt-2 text-[0.9375rem] font-semibold">New code in {secondsLeft} s</p>
        </div>
      )}
    </>
  );
};
