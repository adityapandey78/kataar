'use client';
import { type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  HOLD_ERROR,
  isFreeAt,
  MAX_BUYER_NAME,
  PAID_BY,
  PAID_BY_OPTIONS,
  type PaidBy,
  PERMISSION,
  type PriceChange,
  referenceOf,
  SECTION_KIND,
} from '@kataar/shared';
import { Button } from '@/common/components/button';
import { CancelOrder } from '@/common/components/cancel-order';
import { Connection } from '@/common/components/connection';
import { Field } from '@/common/components/field';
import { Headline } from '@/common/components/headline';
import { Missing } from '@/common/components/missing';
import { NoAccess } from '@/common/components/no-access';
import { Notice, type Told } from '@/common/components/notice';
import { Page } from '@/common/components/page';
import { Panel, Row, Rows, RowsBlank } from '@/common/components/panel';
import { PrintTickets } from '@/common/components/print-tickets';
import { ActionLink, BackLink } from '@/common/components/text-button';
import { Waiting } from '@/common/components/waiting';
import { WhenLines } from '@/common/components/when-lines';
import { BUTTON_NAME } from '@/common/constants/buttons';
import { KEYBOARD_KEY } from '@/common/constants/keyboard';
import { BUTTON_TONE, NOTICE_TONE } from '@/common/constants/looks';
import { MOOD } from '@/common/constants/moods';
import { eventDate, formatPrice, plural } from '@/common/helpers/format';
import { PAID_BY_NAMES } from '@/common/helpers/order-words';
import { placeSections } from '@/common/helpers/seat-geometry';
import { linesInWords } from '@/common/helpers/seat-words';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import { useAnswer } from '@/common/hooks/use-answer';
import { useLiveAvailability } from '@/common/hooks/use-live-availability';
import { ApiError, isUnanswered } from '@/common/services/api';
import type { EventDetails } from '@/common/types/event';
import { SeatSheet } from '@/modules/event/components/seat-sheet';
import { SectionList } from '@/modules/event/components/section-list';
import { VenueMap } from '@/modules/event/components/venue-map';
import {
  batchesShown,
  batchLists,
  dearerInWords,
  type Quote,
  totalNow,
} from '@/modules/event/helpers/batches';
import {
  firstPick,
  type Held,
  heldAtDoorSays,
  letGoSays,
  mayBeSold,
  soldSays,
  takenInWords as moneyInWords,
  typeDigit,
} from '@/modules/event/helpers/box-office';
import { placesLeft } from '@/modules/event/helpers/places-left';
import { whyNotHeld } from '@/modules/event/helpers/says';
import {
  EMPTY_SELECTION,
  setQuantity,
  summarize,
  takenInWords,
  toggleSeat,
  withoutTakenSeats,
} from '@/modules/event/helpers/selection';
import { useBatches } from '@/modules/event/hooks/use-batches';
import {
  doorQuestion,
  holdAtDoor,
  letGoAtDoor,
  type Sale,
  sellAtDoor,
} from '@/modules/event/services/box-office-api';
import { seatIdsAt, seatMapQuestion } from '@/modules/event/services/event-api';

const BOX_OFFICE = '/dashboard/shows/box-office';
/** The latest of this visit. All of them are under Orders. */
const LISTED = 5;
/** The places are no longer held, so the sale starts over. */
const GONE: ReadonlySet<string | null> = new Set([HOLD_ERROR.EXPIRED, HOLD_ERROR.NOT_ACTIVE]);

type Sold = Held & { paidBy: PaidBy; cancelled?: true };

export const SellPage = ({ eventId }: { eventId: string }) => {
  return useAccount().can(PERMISSION.SALE_OPERATE) ? (
    <Loaded eventId={eventId} />
  ) : (
    <NoAccess cannot="sell at the box office" />
  );
};

const Loaded = ({ eventId }: { eventId: string }) => {
  const { slug } = useAccount().active;
  // An old price must not be taken at the door, nor may a sale that was closed look open
  const { data: found, error, reload } = useAnswer(doorQuestion(slug, eventId), { fresh: true });
  if (found) {
    const { event, onSale } = found;
    return (
      <Counter
        key={event.id}
        storeSlug={slug}
        event={event}
        whyNot={onSale && !event.stopped ? null : whyNoSale(event)}
        onOtherPrices={reload}
      />
    );
  }
  return (
    <Page>
      {found === null ? (
        <Missing what="event" href={BOX_OFFICE}>
          Box office
        </Missing>
      ) : (
        <Waiting what="this event" error={error} onRetry={reload} lead>
          <RowsBlank rows={3} />
        </Waiting>
      )}
    </Page>
  );
};

const whyNoSale = ({ cancelled, stopped }: EventDetails): string => {
  if (cancelled) {
    return 'This event is cancelled.';
  }
  if (stopped) {
    return 'Kataar has stopped its sales. The reason is on its page.';
  }
  return "Its sales are closed, also at the door. Open them again on the event's page.";
};

/** One sale after another: choose, take the money, sell. The keyboard never has to leave the button. */
const Counter = ({
  storeSlug,
  event: loaded,
  whyNot,
  onOtherPrices,
}: {
  storeSlug: string;
  event: EventDetails;
  whyNot: string | null;
  onOtherPrices(): unknown;
}) => {
  const {
    data: seatMap = null,
    error: mapError,
    reload: reloadMap,
  } = useAnswer(seatMapQuestion(storeSlug, loaded.id));
  const { availability, live } = useLiveAvailability(storeSlug, loaded.id);
  // A counter stands open all evening, while batches end and sell out
  const { event, at } = useBatches(loaded, { availability, live });
  const [quote, setQuote] = useState<Quote | null>(null);
  const [selection, setSelection] = useState(() => firstPick(event));
  const [openSectionId, setOpenSectionId] = useState<string | null>(null);
  const [told, setTold] = useState<Told | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const [sales, setSales] = useState<Sold[]>([]);
  /** At a door nearly everybody pays like the one before them. */
  const [usual, setUsual] = useState<PaidBy>(PAID_BY.CASH);
  const { busy, run } = useAction();

  /** Where the number keys count: the standing section that was used last. */
  const [counted, setCounted] = useState(
    () => event.sections.find(({ kind }) => kind === SECTION_KIND.GENERAL_ADMISSION)?.id,
  );
  const digits = useRef('');
  /** Sent again with the same key it has to be the same request, whatever the tickets cost by now. */
  const attempt = useRef<{ key: string; expectedTotalMinor: number } | null>(null);
  const main = useRef<HTMLButtonElement>(null);
  const sections = useRef<HTMLHeadingElement>(null);

  // A button that is busy or gone lets go of the keyboard. It comes back to where the next press belongs
  useEffect(() => {
    if (!busy && !held && document.activeElement === document.body) {
      main.current?.focus({ preventScroll: true });
    }
  }, [busy, held]);

  const stillFree =
    availability && !busy
      ? withoutTakenSeats(selection, (index) => isFreeAt(availability.seats, index))
      : null;
  if (stillFree) {
    setSelection(stillFree);
    setTold(takenInWords(selection, stillFree, seatMap));
  }
  const left = useMemo(
    () =>
      Object.fromEntries(
        event.sections.map((section) => [
          section.id,
          placesLeft(section, {
            availability,
            rows: seatMap?.sections.find(({ id }) => id === section.id)?.rows,
            mapFailed: mapError !== null,
            live,
          }),
        ]),
      ),
    [availability, seatMap, mapError, live, event.sections],
  );
  const isFree = useCallback(
    (index: number) => availability !== null && isFreeAt(availability.seats, index),
    [availability],
  );
  const { seats: picked } = selection;
  const isSelected = useCallback((index: number) => picked.has(index), [picked]);
  const placed = useMemo(() => seatMap && placeSections(seatMap), [seatMap]);

  const change = (next: typeof selection) => {
    // Other places are another try, and must not get the answer of the one before
    attempt.current = null;
    setTold(null);
    setSelection(next);
  };
  const most = event.maxTicketsPerHold;
  const quantity = (sectionId: string, wanted: number) => {
    setCounted(sectionId);
    change(
      setQuantity(selection, sectionId, wanted, Math.min(most, left[sectionId]?.left ?? most)),
    );
  };
  const typeNumber = (press: KeyboardEvent) => {
    if (
      !/^\d$/.test(press.key) ||
      press.ctrlKey ||
      press.metaKey ||
      press.altKey ||
      busy ||
      !counted ||
      openSectionId
    ) {
      digits.current = '';
      return;
    }
    digits.current = typeDigit(digits.current, press.key, most);
    quantity(counted, Number(digits.current));
  };

  const picks = summarize(selection, event, seatMap);
  const summary = { ...picks, totalMinor: totalNow(quote, selection, picks.totalMinor) };
  const batches = useMemo(() => batchLists(event, at), [event, at]);
  const hold = () => {
    digits.current = '';
    if (summary.count === 0) {
      return sections.current?.focus();
    }
    attempt.current ??= { key: crypto.randomUUID(), expectedTotalMinor: summary.totalMinor };
    const { key, expectedTotalMinor } = attempt.current;
    const says = heldAtDoorSays(summary.count);
    return run(async () => {
      try {
        const generalAdmission = Object.entries(selection.quantities).flatMap(
          ([sectionId, wanted]) => (wanted > 0 ? [{ sectionId, quantity: wanted }] : []),
        );
        const got = await holdAtDoor(
          event.id,
          {
            seatIds: await seatIdsAt(storeSlug, event.id, seatMap, selection.seats),
            generalAdmission,
            expectedTotalMinor,
          },
          key,
        );
        setHeld({ ...got, lines: summary.lines });
        change(EMPTY_SELECTION);
        setOpenSectionId(null);
      } catch (failure) {
        // A refusal is an answer: the next press asks anew
        if (failure instanceof ApiError) {
          attempt.current = null;
        }
        if (failure instanceof ApiError && failure.code === HOLD_ERROR.PRICE_CHANGED) {
          const now = failure.details as unknown as PriceChange;
          setQuote({ selection, totalMinor: now.totalMinor });
          setTold(
            dearerInWords(now, {
              count: summary.count,
              wasMinor: expectedTotalMinor,
              seen: batchesShown(event, at),
            }),
          );
          // The organizer may have changed the batches since this page was opened
          void onOtherPrices();
          throw failure;
        }
        setTold(
          isUnanswered(failure)
            ? { title: 'We could not tell', text: says.unsure!.reason, mark: MOOD.OOPS }
            : whyNotHeld(failure, event),
        );
        throw failure;
      }
    }, says);
  };
  const next = () => {
    setHeld(null);
    change(firstPick(event));
  };

  const onHold = () => void hold();
  return (
    <Page showId={event.id}>
      <BackLink href={BOX_OFFICE} className="-mt-4 mb-4">
        Box office
      </BackLink>
      <Headline max={18}>{event.name}</Headline>
      <p className="mt-4 text-lg text-mute">
        <WhenLines event={event} timezone={event.venue.timezone} />
      </p>
      <div className="mt-10 grid items-start gap-x-20 gap-y-14 lg:grid-cols-[minmax(0,1fr)_25rem]">
        {whyNot && <Notice title="Nothing can be sold now" text={whyNot} />}
        {whyNot === null && held && (
          <Payment
            held={held}
            timezone={event.venue.timezone}
            usual={usual}
            onSold={(paidBy) => {
              setUsual(paidBy);
              setSales([{ ...held, paidBy }, ...sales].slice(0, LISTED));
              next();
            }}
            onLetGo={next}
            onGone={(why) => {
              next();
              setTold(why);
            }}
          />
        )}
        {whyNot === null && !held && (
          // The number keys count only while the keyboard is in here
          // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- what they do can be done with the buttons too
          <div onKeyDown={typeNumber}>
            <div className="flex items-end justify-between gap-4 border-b border-line pb-4">
              <h2
                ref={sections}
                tabIndex={-1}
                className="text-2xl font-bold tracking-[-0.02em] outline-none lg:text-3xl"
              >
                Who is next?
              </h2>
              <Connection live={live} />
            </div>
            {event.hasMap && !(seatMap && !placed) && (
              <VenueMap
                map={
                  seatMap &&
                  placed && { sections: placed, stage: seatMap.stage, isFree, isSelected }
                }
                error={mapError}
                onRetry={reloadMap}
                sections={event.sections}
                known
                canChoose={!busy}
                whyNot={null}
                limit={summary.count >= most ? most : null}
                onToggleSeat={(index) => change(toggleSeat(selection, index, most))}
                onStandingSection={(id) =>
                  document.getElementById(`section-${id}`)?.scrollIntoView({ block: 'center' })
                }
              />
            )}
            <SectionList
              // The limit for one person is for buyers online
              event={{ ...event, maxTicketsPerPerson: null }}
              batches={batches}
              availability={left}
              quantities={selection.quantities}
              selection={summary}
              busy={busy}
              canChoose
              closed={false}
              known
              onOpenSection={setOpenSectionId}
              onQuantity={quantity}
            />
            {counted && (
              <p className="mt-2 text-[0.9375rem] text-faint max-lg:hidden">
                On a keyboard, type how many and press Enter.
              </p>
            )}
            {told && openSectionId === null && (
              <div className="mt-6">
                <Notice tone={NOTICE_TONE.FAILED} {...told} />
              </div>
            )}
            {/* The sheet has one of its own */}
            {openSectionId === null && (
              <div className="sticky bottom-4 z-20 mt-8 rounded-xl bg-lifted p-4 shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_0_0_1px_var(--color-line),0_30px_60px_rgb(0_0_0/.8)] sm:flex sm:items-center sm:gap-8 lg:pl-7">
                <div className="flex min-w-0 grow items-end justify-between gap-4 px-1">
                  <output className="min-w-0">
                    <span className="block font-bold">
                      {summary.count === 0 ? 'Nothing chosen yet' : plural(summary.count, 'ticket')}
                    </span>
                    <span className="block truncate text-[0.9375rem] text-mute">
                      {linesInWords(summary.lines)}
                    </span>
                  </output>
                  {summary.count > 0 && (
                    <p className="display figures shrink-0 text-[2rem]">
                      {formatPrice(summary.totalMinor, summary.currency)}
                    </p>
                  )}
                </div>
                <Button
                  ref={main}
                  busy={busy}
                  onClick={onHold}
                  className="max-sm:mt-4 max-sm:w-full"
                >
                  {summary.count === 0
                    ? 'Choose places'
                    : `Hold ${plural(summary.count, 'ticket')}`}
                </Button>
              </div>
            )}
            {openSectionId && (
              <SeatSheet
                event={event}
                signedOut={false}
                mapError={mapError}
                onRetryMap={reloadMap}
                availability={left}
                selection={summary}
                quantities={selection.quantities}
                busy={busy}
                error={told}
                live={live}
                room={null}
                now={0}
                openSection={{
                  id: openSectionId,
                  rows: seatMap?.sections.find(({ id }) => id === openSectionId)?.rows ?? null,
                  isFree,
                  isSelected,
                }}
                onOpenSection={setOpenSectionId}
                onToggleSeat={(index) => change(toggleSeat(selection, index, most))}
                onHold={onHold}
              />
            )}
          </div>
        )}
        {sales.length > 0 && (
          <Panel title="Just sold">
            <Rows>
              {sales.map((sale) => (
                <Row
                  key={sale.id}
                  title={`${referenceOf(sale.id)}, ${moneyInWords(sale, sale.paidBy)}`}
                  detail={
                    sale.cancelled
                      ? 'Cancelled'
                      : `${plural(sale.lines.length, 'ticket')}: ${linesInWords(sale.lines)}`
                  }
                  action={
                    !sale.cancelled && (
                      <>
                        <PrintTickets orderId={sale.id} reference={referenceOf(sale.id)} />
                        <CancelOrder
                          order={{
                            ...sale,
                            reference: referenceOf(sale.id),
                            tickets: sale.lines.length,
                            totalMinor: sale.paidBy === PAID_BY.FREE ? 0 : sale.totalMinor,
                          }}
                          onDone={() =>
                            setSales((all) =>
                              all.map((one) =>
                                one.id === sale.id ? { ...one, cancelled: true } : one,
                              ),
                            )
                          }
                        />
                      </>
                    )
                  }
                />
              ))}
            </Rows>
            <ActionLink href={`/dashboard/orders?eventId=${event.id}`} className="mt-3">
              All orders of this event
            </ActionLink>
          </Panel>
        )}
      </div>
    </Page>
  );
};

interface PaymentProps {
  held: Held;
  timezone: string;
  usual: PaidBy;
  onSold(paidBy: PaidBy): void;
  onLetGo(): void;
  onGone(why: Told): void;
}

/** The places are safe, so the money can be taken. Enter sells, the arrow keys choose how it was paid. */
const Payment = ({ held, timezone, usual, onSold, onLetGo, onGone }: PaymentProps) => {
  const isFree = held.totalMinor === 0;
  const [paidBy, setPaidBy] = useState<PaidBy>(
    isFree || usual !== PAID_BY.FREE ? usual : PAID_BY.CASH,
  );
  /** What was sent and may be sold, though no answer came. From then on nothing can be changed or let go: only the API knows, so the button asks it. */
  const [asked, setAsked] = useState<Sale | null>(null);
  const { busy, pressed, error, run } = useAction();
  const ways = useRef<HTMLFieldSetElement>(null);
  const sell = useRef<HTMLButtonElement>(null);
  const way = isFree ? 'free' : paidBy;
  const count = held.lines.length;
  useEffect(() => {
    (ways.current?.querySelector<HTMLInputElement>(':checked') ?? sell.current)?.focus();
  }, []);
  // What had the keyboard can no longer be used
  useEffect(() => {
    if (asked && !busy) {
      sell.current?.focus();
    }
  }, [asked, busy]);

  const send = async (form: FormData) => {
    const sale: Sale = asked ?? {
      paidBy: way,
      buyerName: String(form.get('name')),
      buyerEmail: String(form.get('email')).trim() || null,
    };
    await run(
      async () => {
        try {
          return await sellAtDoor(held.id, sale);
        } catch (failure) {
          if (failure instanceof ApiError && GONE.has(failure.code)) {
            onGone({
              title: 'Not sold',
              text: 'Time ran out, and the tickets went back on sale. Hold them again. If you have the money already, do not take it twice.',
              mark: MOOD.PITY,
            });
          }
          setAsked(mayBeSold(failure, asked !== null) ? sale : null);
          throw failure;
        }
      },
      soldSays(held, sale.buyerEmail),
      { leave: onSold },
    );
  };
  return (
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- it only leaves out a key that repeats itself
    <form
      aria-labelledby="payment"
      onSubmit={(submit) => {
        submit.preventDefault();
        if (!busy) {
          void send(new FormData(submit.currentTarget));
        }
      }}
      // A key that is held down has held the tickets. Selling them takes a press of its own
      onKeyDown={(press) =>
        press.repeat && press.key === KEYBOARD_KEY.ENTER && press.preventDefault()
      }
      className="grid gap-7"
    >
      <div>
        <h2 id="payment" className="text-2xl font-bold tracking-[-0.02em] lg:text-3xl">
          {way === PAID_BY.FREE ? 'Give the tickets' : 'Take the payment'}
        </h2>
        <p className="display figures mt-5 text-[clamp(4rem,20vw,6rem)]">
          {way === PAID_BY.FREE ? 'Free' : formatPrice(held.totalMinor, held.currency)}
        </p>
        <p className="mt-3 text-lg">
          {plural(count, 'ticket')}: {linesInWords(held.lines)}
        </p>
        <p className="text-mute">Held until {eventDate(held.expiresAt, timezone).time}</p>
      </div>
      {!isFree && (
        <fieldset ref={ways} disabled={asked !== null} className="min-w-0">
          <legend className="mb-2.5 font-semibold">Paid by</legend>
          <div className="flex flex-wrap gap-2">
            {PAID_BY_OPTIONS.map((one) => (
              <label key={one} className="chip">
                <input
                  type="radio"
                  name="paidBy"
                  className="sr-only"
                  checked={one === paidBy}
                  onChange={() => setPaidBy(one)}
                />
                {PAID_BY_NAMES[one]}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset disabled={asked !== null} className="grid min-w-0 gap-5 sm:grid-cols-2">
        <Field
          label="Name, if they like"
          name="name"
          maxLength={MAX_BUYER_NAME}
          autoComplete="off"
        />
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
      {error && (
        <Notice
          tone={NOTICE_TONE.FAILED}
          title={asked ? 'We could not tell' : 'Not sold'}
          text={error}
        />
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          ref={sell}
          type="submit"
          busy={busy && pressed !== BUTTON_NAME.LET_GO}
          disabled={busy}
          className="max-sm:w-full"
        >
          {asked ? 'Ask again' : `Sell ${plural(count, 'ticket')}`}
        </Button>
        {!asked && (
          <Button
            tone={BUTTON_TONE.QUIET}
            busy={busy && pressed === BUTTON_NAME.LET_GO}
            disabled={busy}
            onClick={() =>
              void run(() => letGoAtDoor(held.id), letGoSays(count), {
                button: BUTTON_NAME.LET_GO,
                leave: onLetGo,
              })
            }
            className="max-sm:w-full"
          >
            Let them go
          </Button>
        )}
      </div>
    </form>
  );
};
