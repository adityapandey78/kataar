import { ADMISSION_MS } from '@kataar/shared';
import { Digits } from '@/common/components/digits';
import { Queue } from '@/common/components/queue';
import { LAST_MINUTE_SECONDS } from '@/common/constants/time';
import { formatCountdown } from '@/common/helpers/format';
import { secondsUntil } from '@/common/hooks/use-server-time';

const STROKES = 60;

/** Goes with them over the seats too, because it runs out. */
export const TurnTime = ({ until, now }: { until: string; now: number }) => {
  const secondsLeft = secondsUntil(until, now);
  const isLastMinute = secondsLeft <= LAST_MINUTE_SECONDS;
  return (
    <div className={`flex grow items-end gap-4 px-1 lg:px-0 ${isLastMinute ? 'text-rani' : ''}`}>
      <p role="timer" className="display min-w-[2.7em] shrink-0 text-[2rem] !leading-[0.86]">
        <Digits>{formatCountdown(secondsLeft)}</Digits>
      </p>
      <div className="min-w-0 grow">
        <p className="mb-1.5 text-[0.9375rem] leading-none font-semibold">
          {isLastMinute ? 'Last minute to choose' : 'left to choose'}
        </p>
        <Queue
          total={STROKES}
          left={Math.min(STROKES, Math.ceil((STROKES * secondsLeft * 1000) / ADMISSION_MS))}
          className="block !h-3"
        />
      </div>
    </div>
  );
};
