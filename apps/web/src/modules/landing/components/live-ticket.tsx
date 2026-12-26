'use client';

import { useMemo } from 'react';
import { TICKET_CODE_SECONDS } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Queue } from '@/common/components/queue';
import { EntryCode, SeatNumbers, TicketCard } from '@/common/components/ticket';
import { Tilt } from '@/common/components/tilt';
import { TICKET_STOCK } from '@/common/constants/looks';
import { INDIA_TIME_ZONE } from '@/common/constants/time';
import { qrPath } from '@/common/helpers/qr';
import { useShow } from '@/modules/landing/components/show';
import { useExampleCode } from '@/modules/landing/hooks/use-example-code';
import { useVisible } from '@/modules/landing/hooks/use-visible';
import type { ScreenshotButtonsProps } from '@/modules/landing/types/components';

export const LiveTicket = () => {
  const [areaRef, isVisible] = useVisible<HTMLDivElement>();
  const {
    code,
    secondsLeft,
    screenshotCode,
    isScreenshotOld,
    takeScreenshot,
    dropScreenshot,
    skipToNextCode,
  } = useExampleCode(isVisible);

  return (
    <div
      ref={areaRef}
      className="grid items-center gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
    >
      <div>
        <h2 className="display text-[clamp(3.25rem,15vw,4.5rem)] lg:text-[clamp(5rem,7.4vw,7.75rem)]">
          Screenshots stay outside
        </h2>
        <p className="mt-6 max-w-[30rem] text-xl leading-snug font-semibold lg:mt-8 lg:text-2xl">
          The code on a ticket changes every 30 seconds, so a screenshot is soon worth nothing.
        </p>
        <ScreenshotButtons
          hasScreenshot={screenshotCode !== null}
          isScreenshotOld={isScreenshotOld}
          onTake={takeScreenshot}
          onSkip={skipToNextCode}
          onDrop={dropScreenshot}
        />
      </div>

      <div className="relative mx-auto w-full max-w-[33rem] pb-4">
        <Tilt className="relative z-10 mx-auto w-[min(100%,23rem)] lg:ml-0">
          <ExampleTicket code={code} secondsLeft={secondsLeft} />
        </Tilt>
        {screenshotCode !== null && (
          <div className="land-shot" data-stale={isScreenshotOld}>
            <div aria-hidden inert>
              <ExampleTicket code={screenshotCode} secondsLeft={null} />
            </div>
            {isScreenshotOld && <p className="stamp land-stamp display !text-nowrap">Too old</p>}
          </div>
        )}
      </div>
    </div>
  );
};

const ScreenshotButtons = ({
  hasScreenshot,
  isScreenshotOld,
  onTake,
  onSkip,
  onDrop,
}: ScreenshotButtonsProps) => (
  <div className="mt-7 flex flex-wrap items-center gap-3.5">
    {!hasScreenshot && (
      <Button className="land-dark" onClick={onTake}>
        Take a screenshot
      </Button>
    )}
    {hasScreenshot && !isScreenshotOld && (
      <Button className="land-dark" onClick={onSkip}>
        Skip to the next code
      </Button>
    )}
    {isScreenshotOld && (
      <Button className="land-dark" onClick={onDrop}>
        Throw it away
      </Button>
    )}
    <output className="font-semibold">
      {hasScreenshot && describeScreenshot(isScreenshotOld)}
    </output>
  </div>
);

const describeScreenshot = (isOld: boolean): string =>
  isOld ? 'Your screenshot no longer works.' : 'Got it. Now wait for the code to change.';

/** `secondsLeft` is null on a screenshot, where no time passes. */
const ExampleTicket = ({ code, secondsLeft }: { code: number; secondsLeft: number | null }) => {
  const { name, seed, seat } = useShow();
  const qr = useMemo(
    () => qrPath(`Kataar example ticket, not valid anywhere. Code ${code}`),
    [code],
  );
  return (
    <TicketCard
      stock={TICKET_STOCK.PRINTED}
      event={{
        id: seed,
        name,
        startsAt: '2027-01-16T15:30:00.000Z',
        timezone: INDIA_TIME_ZONE,
        venue: 'Your venue',
      }}
    >
      <div className="flex items-end justify-between gap-5">
        <p className="pb-1 leading-tight font-semibold">
          {seat.section}
          <span className="block opacity-85">Example</span>
        </p>
        <SeatNumbers row={seat.row} number={seat.number} />
      </div>
      <EntryCode qr={qr} label="Example entry code" className="mt-4 w-full rounded bg-white" />
      <Queue
        total={TICKET_CODE_SECONDS}
        left={secondsLeft ?? TICKET_CODE_SECONDS}
        className="mt-4 !h-3.5"
      />
      <p className="figures mt-2 text-[0.9375rem] font-semibold">
        {secondsLeft === null ? 'A picture of a code' : `New code in ${secondsLeft} s`}
      </p>
    </TicketCard>
  );
};
