'use client';
import { useEffect, useRef, useState } from 'react';
import { MAX_BUYER_NAME, PAID_BY, PAID_BY_OPTIONS, type PaidBy } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { RadioChips } from '@/common/components/check-chips';
import { Field } from '@/common/components/field';
import { Notice } from '@/common/components/notice';
import { KEYBOARD_KEY } from '@/common/constants/keyboard';
import { BUTTON_TONE, NOTICE_TONE } from '@/common/constants/looks';
import { eventDate, formatPrice, plural } from '@/common/helpers/format';
import { PAID_BY_NAMES } from '@/common/helpers/order-text';
import { linesInWords } from '@/common/helpers/seat-text';
import { useDoorSale } from '@/modules/event/hooks/use-door-sale';
import type { PaymentProps } from '@/modules/event/types/pages';

export const PaymentForm = (props: PaymentProps) => {
  const { held, timezone, lastPaymentMethod } = props;
  const isFree = held.totalMinor === 0;
  const isUsualForPaid = isFree || lastPaymentMethod !== PAID_BY.FREE;
  const [chosenMethod, setChosenMethod] = useState<PaidBy>(
    isUsualForPaid ? lastPaymentMethod : PAID_BY.CASH,
  );
  const paidBy = isFree ? PAID_BY.FREE : chosenMethod;
  const { isUnconfirmed, busy, isReleasing, error, sell, release } = useDoorSale(props);
  const methods = useRef<HTMLFieldSetElement>(null);
  const sellButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const checkedMethod = methods.current?.querySelector<HTMLInputElement>(':checked');
    (checkedMethod ?? sellButton.current)?.focus();
  }, []);
  // What had the keyboard can no longer be used
  useEffect(() => {
    if (isUnconfirmed && !busy) {
      sellButton.current?.focus();
    }
  }, [isUnconfirmed, busy]);

  const sellFromForm = (form: FormData) =>
    sell({
      paidBy,
      buyerName: String(form.get('name')),
      buyerEmail: String(form.get('email')).trim() || null,
    });

  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- it only leaves out a key that repeats itself
    <form
      aria-labelledby="payment"
      onSubmit={(event) => {
        event.preventDefault();
        if (!busy) {
          void sellFromForm(new FormData(event.currentTarget));
        }
      }}
      // A key that is held down has held the tickets. Selling them takes a press of its own
      onKeyDown={(event) =>
        event.repeat && event.key === KEYBOARD_KEY.ENTER && event.preventDefault()
      }
      className="grid gap-7"
    >
      <PaymentSummary held={held} timezone={timezone} isFree={paidBy === PAID_BY.FREE} />
      {!isFree && (
        <RadioChips
          ref={methods}
          legend="Paid by"
          options={PAID_BY_OPTIONS}
          value={chosenMethod}
          disabled={isUnconfirmed}
          name={(method) => PAID_BY_NAMES[method]}
          onChange={(method) => setChosenMethod(method)}
        />
      )}
      <BuyerFields isDisabled={isUnconfirmed} />
      {error && (
        <Notice
          tone={NOTICE_TONE.FAILED}
          title={isUnconfirmed ? 'We could not tell' : 'Not sold'}
          text={error}
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          ref={sellButton}
          type="submit"
          busy={busy && !isReleasing}
          disabled={busy}
          className="max-sm:w-full"
        >
          {isUnconfirmed ? 'Ask again' : `Sell ${plural(held.lines.length, 'ticket')}`}
        </Button>
        {!isUnconfirmed && (
          <Button
            tone={BUTTON_TONE.QUIET}
            busy={isReleasing}
            disabled={busy}
            onClick={release}
            className="max-sm:w-full"
          >
            Let them go
          </Button>
        )}
      </div>
    </form>
  );
};

const PaymentSummary = ({
  held: { totalMinor, currency, lines, expiresAt },
  timezone,
  isFree,
}: Pick<PaymentProps, 'held' | 'timezone'> & { isFree: boolean }) => (
  <div>
    <h2 id="payment" className="text-2xl font-bold tracking-[-0.02em] lg:text-3xl">
      {isFree ? 'Give the tickets' : 'Take the payment'}
    </h2>
    <p className="display figures mt-5 text-[clamp(4rem,20vw,6rem)]">
      {isFree ? 'Free' : formatPrice(totalMinor, currency)}
    </p>
    <p className="mt-3 text-lg">
      {plural(lines.length, 'ticket')}: {linesInWords(lines)}
    </p>
    <p className="text-mute">Held until {eventDate(expiresAt, timezone).time}</p>
  </div>
);

const BuyerFields = ({ isDisabled }: { isDisabled: boolean }) => (
  <fieldset disabled={isDisabled} className="grid min-w-0 gap-5 sm:grid-cols-2">
    <Field label="Name, if they like" name="name" maxLength={MAX_BUYER_NAME} autoComplete="off" />
    <Field
      label="Email, if they like"
      name="email"
      type="email"
      maxLength={254}
      autoComplete="off"
      inputMode="email"
      autoCapitalize="none"
      spellCheck={false}
      hint="Their ticket goes there."
    />
  </fieldset>
);
