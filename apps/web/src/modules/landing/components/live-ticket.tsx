'use client';

import { useMemo, useState } from 'react';
import { TICKET_CODE_SECONDS } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Queue } from '@/common/components/queue';
import { EntryCode, SeatNumbers, TicketObject } from '@/common/components/ticket';
import { Tilt } from '@/common/components/tilt';
import { TICKET_STOCK } from '@/common/constants/looks';
import { qrPath } from '@/common/helpers/qr';
import { useEvery } from '@/common/hooks/use-every';
import { useShow } from '@/modules/landing/components/show';
import { useVisible } from '@/modules/landing/hooks/use-visible';

export const LiveTicket = () => {
  const [seconds, setSeconds] = useState(0);
  const [shotOf, setShotOf] = useState<number | null>(null);
  const [area, visible] = useVisible<HTMLDivElement>();
  useEvery(1_000, visible, () => setSeconds((value) => value + 1));

  const code = Math.floor(seconds / TICKET_CODE_SECONDS);
  const left = TICKET_CODE_SECONDS - (seconds % TICKET_CODE_SECONDS);
  const stale = shotOf !== null && shotOf !== code;

  return (
    <div
      ref={area}
      className="grid items-center gap-x-16 gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]"
    >
      <div>
        <h2 className="display text-[clamp(3.25rem,15vw,4.5rem)] lg:text-[clamp(5rem,7.4vw,7.75rem)]">
          Screenshots stay outside
        </h2>
        <p className="mt-6 max-w-[30rem] text-xl leading-snug font-semibold lg:mt-8 lg:text-2xl">
          The code on a ticket changes every 30 seconds, so a screenshot is soon worth nothing.
        </p>
        <div className="mt-7 flex flex-wrap items-center gap-3.5">
          {shotOf === null && (
            <Button className="land-dark" onClick={() => setShotOf(code)}>
              Take a screenshot
            </Button>
          )}
          {shotOf !== null && !stale && (
            <Button
              className="land-dark"
              onClick={() => setSeconds((code + 1) * TICKET_CODE_SECONDS)}
            >
              Skip to the next code
            </Button>
          )}
          {stale && (
            <Button className="land-dark" onClick={() => setShotOf(null)}>
              Throw it away
            </Button>
          )}
          <output className="font-semibold">
            {shotOf !== null &&
              (stale
                ? 'Your screenshot no longer works.'
                : 'Got it. Now wait for the code to change.')}
          </output>
        </div>
      </div>

      <div className="relative mx-auto w-full max-w-[33rem] pb-4">
        <Tilt className="relative z-10 mx-auto w-[min(100%,23rem)] lg:ml-0">
          <Pass code={code} left={left} />
        </Tilt>
        {shotOf !== null && (
          <div className="land-shot" data-stale={stale}>
            <div aria-hidden inert>
              <Pass code={shotOf} left={null} />
            </div>
            {stale && <p className="stamp land-stamp display !text-nowrap">Too old</p>}
          </div>
        )}
      </div>
    </div>
  );
};

const Pass = ({ code, left }: { code: number; left: number | null }) => {
  const { name, seed, seat } = useShow();
  const qr = useMemo(
    () => qrPath(`Kataar example ticket, not valid anywhere. Code ${code}`),
    [code],
  );
  return (
    <TicketObject
      stock={TICKET_STOCK.PRINTED}
      event={{
        id: seed,
        name,
        startsAt: '2027-01-16T15:30:00.000Z',
        timezone: 'Asia/Kolkata',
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
        left={left ?? TICKET_CODE_SECONDS}
        className="mt-4 !h-3.5"
      />
      <p className="figures mt-2 text-[0.9375rem] font-semibold">
        {left === null ? 'A picture of a code' : `New code in ${left} s`}
      </p>
    </TicketObject>
  );
};
