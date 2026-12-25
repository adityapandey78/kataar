'use client';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EVENT_STATUS, HOLD_ERROR, isFreeAt, type PriceChange } from '@kataar/shared';
import { SOUND } from '@/common/constants/sounds';
import { keepForAfter, takeAfter } from '@/common/helpers/after-sign-in';
import { formatDay } from '@/common/helpers/format';
import { announceDone, announceFailed } from '@/common/helpers/operation';
import { placeSections } from '@/common/helpers/seat-geometry';
import { isOver } from '@/common/helpers/show-state';
import { signInPath } from '@/common/helpers/sign-in-path';
import { play } from '@/common/helpers/sound';
import { useAnswer } from '@/common/hooks/use-answer';
import { useCheck } from '@/common/hooks/use-check';
import { useLastExplore } from '@/common/hooks/use-last-explore';
import { useLiveAvailability } from '@/common/hooks/use-live-availability';
import { useMyTickets } from '@/common/hooks/use-my-tickets';
import { ApiError, messageOf } from '@/common/services/api';
import { useViewer } from '@/common/services/auth-client';
import type { EventDetails, SeriesDates } from '@/common/types/event';
import type { DatesOfEvent } from '@/modules/event/components/date-tickets';
import { EventScreen } from '@/modules/event/components/event-screen';
import { PICKED_BEFORE } from '@/modules/event/constants/seats';
import { ROOM_STEP } from '@/modules/event/constants/waiting-room';
import {
  batchesShown,
  batchLists,
  dearerInWords,
  overSince,
  type Quote,
  totalNow,
} from '@/modules/event/helpers/batches';
import { mineAt } from '@/modules/event/helpers/mine';
import { placesLeft } from '@/modules/event/helpers/places-left';
import { dateSays, holdSays, whyNotHeld } from '@/modules/event/helpers/says';
import {
  carriedTo,
  elsewhereInWords,
  EMPTY_SELECTION,
  fewerInWords,
  fittedTo,
  letGoInWords,
  type Selection,
  setQuantity,
  summarize,
  takenInWords,
  ticketCount,
  toggleSeat,
  withoutTakenSeats,
} from '@/modules/event/helpers/selection';
import { useBatches } from '@/modules/event/hooks/use-batches';
import { CROWD_MS, useEvent } from '@/modules/event/hooks/use-event';
import { useOpening } from '@/modules/event/hooks/use-opening';
import { useRoom } from '@/modules/event/hooks/use-room';
import {
  getEvent,
  getSeries,
  placeHold,
  reportEvent,
  seatIdsAt,
  seatMapQuestion,
} from '@/modules/event/services/event-api';
import type { Problem } from '@/modules/event/types';

/** The event has changed since this page asked for it. */
const CHANGED: ReadonlySet<string> = new Set([
  HOLD_ERROR.EVENT_NOT_ON_SALE,
  HOLD_ERROR.EVENT_STARTED,
  HOLD_ERROR.SALES_ENDED,
  HOLD_ERROR.SALES_NOT_OPEN,
  HOLD_ERROR.BETWEEN_BATCHES,
]);
/** Their turn in the waiting room does not count any more, or there was no waiting room when this page was opened. */
const TURN_OVER: ReadonlySet<string> = new Set([
  HOLD_ERROR.NOT_ADMITTED,
  HOLD_ERROR.ADMISSION_USED,
]);
/** What the toast is about: a hold that worked takes the place of one that did not. */
const HOLDING = {};
const CHOOSING = {};
const anySeat = () => true;
/** What somebody had picked when they were asked to sign in. */
const PICKED = 'picked';
interface Picked {
  eventId: string;
  seats: number[];
  quantities: Selection['quantities'];
  /** What it cost then, and the batches it was from. */
  totalMinor: number;
  seen: string[];
}
/** After a hold has run out, for the API to say so too. */
const A_MOMENT_MS = 1_000;

interface PageProps {
  storeSlug: string;
  storeName: string;
  event: EventDetails;
  /** Null for an event with one date, and when the dates did not come. */
  series: SeriesDates | null;
}

/** An event, and for a series the dates it is on. Another date is another event, which takes the place of this one without a new page. */
export const EventPage = ({ storeSlug, storeName, event: opened, series: loaded }: PageProps) => {
  const [event, setEvent] = useState(opened);
  const [series, setSeries] = useState(loaded);
  const [going, setGoing] = useState<string | null>(null);
  const [carried, setCarried] = useState({ selection: EMPTY_SELECTION, wasPicked: false });
  const pressed = useRef<string | null>(null);

  const askDates = () => {
    if (event.seriesId) {
      getSeries(storeSlug, event.seriesId).then(setSeries, () => {});
    }
  };
  const choose = async (id: string, selection: Selection) => {
    pressed.current = id;
    setGoing(id === event.id ? null : id);
    if (id === event.id) {
      return;
    }
    try {
      const next = await getEvent(storeSlug, id);
      if (pressed.current !== id) {
        return;
      } // they have pressed another one since
      setCarried({
        selection: carriedTo(selection, event, next),
        wasPicked: ticketCount(selection) > 0,
      });
      setEvent(next);
      window.history.replaceState(null, '', `/${storeSlug}/events/${id}`);
      askDates(); // places may have gone since the page was opened
    } catch (failure) {
      if (pressed.current === id) {
        announceFailed(CHOOSING, dateSays(event), failure);
      }
    }
    if (pressed.current === id) {
      setGoing(null);
    }
  };

  return (
    <OneDate
      key={event.id}
      storeSlug={storeSlug}
      storeName={storeName}
      event={event}
      carried={carried}
      dates={event.seriesId ? { series, going, isNext: event !== opened, onRetry: askDates } : null}
      onChoose={(id, selection) => void choose(id, selection)}
    />
  );
};

interface OneDateProps extends Omit<PageProps, 'series'> {
  /** What was picked on the date before. */
  carried: { selection: Selection; wasPicked: boolean };
  dates: Omit<DatesOfEvent, 'onChoose'> | null;
  onChoose(id: string, selection: Selection): void;
}

const OneDate = ({
  storeSlug,
  storeName,
  event: loaded,
  carried,
  dates,
  onChoose,
}: OneDateProps) => {
  const router = useRouter();
  const { viewer, signedOut } = useViewer();
  const {
    data: seatMap = null,
    error: mapError,
    reload: reloadMap,
  } = useAnswer(seatMapQuestion(storeSlug, loaded.id));
  const [openSectionId, setOpenSectionId] = useState<string | null>(null);
  const [selection, setSelection] = useState(carried.selection);
  /** Where it was picked, until it is compared with what is left here and now: for another date, or before signing in. */
  const [broughtFrom, setBroughtFrom] = useState<
    typeof PICKED_BEFORE.ON_OTHER_DATE | typeof PICKED_BEFORE.BEFORE_SIGN_IN | null
  >(ticketCount(carried.selection) > 0 ? PICKED_BEFORE.ON_OTHER_DATE : null);
  /** What the API has said that these places cost, when that is more than what stands on the page. */
  const [quote, setQuote] = useState<Quote | null>(null);
  /** What the buyer has read that they cost, and from which batches. */
  const [priced, setPriced] = useState<{
    selection: Selection;
    count: number;
    totalMinor: number;
    seen: ReadonlySet<string>;
  }>({ selection, count: 0, totalMinor: 0, seen: new Set() });
  useEffect(() => {
    // Of another date it stays, until that one is looked at
    const picked = takeAfter<Picked>(PICKED, ({ eventId }) => eventId === loaded.id);
    if (!picked || carried.wasPicked) {
      return;
    }
    const again = { seats: new Set(picked.seats), quantities: picked.quantities };
    // oxlint-disable-next-line react/set-state-in-effect -- only this tab knows it, and the server has drawn the page without
    setSelection(again);
    setPriced({
      selection: again,
      count: ticketCount(again),
      totalMinor: picked.totalMinor,
      seen: new Set(picked.seen),
    });
    setBroughtFrom(PICKED_BEFORE.BEFORE_SIGN_IN);
  }, [loaded.id, carried.wasPicked]);
  // ponytail: whoever opens the event in a new tab, or comes back tomorrow by its link, counts as not from Explore. A note that lasts longer would have to be asked for
  const fromExplore = useLastExplore() !== null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Problem | null>(() =>
    carried.wasPicked && broughtFrom === null
      ? elsewhereInWords(formatDay(loaded.startsAt, loaded.venue.timezone))
      : null,
  );
  /** What the API said when they turned out to hold tickets already, for example from another tab. */
  const [refusal, setRefusal] = useState<string | null>(null);

  const { event: known, lookAgain, close } = useEvent(storeSlug, loaded);
  const here = `/${storeSlug}/events/${known.id}`;
  const askToSignIn = useCallback(
    () => router.push(signInPath(storeSlug, here)),
    [router, storeSlug, here],
  );
  const selling = known.status !== EVENT_STATUS.CLOSED;
  const { passing, check } = useCheck();
  const waitingRoom = useRoom(storeSlug, known, {
    running: selling && known.waitingRoom,
    viewer,
    asked: viewer !== null || signedOut,
    onClosed: close,
    lookAgain,
    onSignedOut: askToSignIn,
    onError: setError,
    passing,
  });
  const room = known.waitingRoom ? waitingRoom.room : null;
  const step = room?.step.name;
  const follows = room === null || (waitingRoom.opensAt === null && step === ROOM_STEP.INSIDE);
  const { availability: latest, live } = useLiveAvailability(storeSlug, known.id, follows);
  const { event, at } = useBatches(known, { availability: latest, live });
  const opening = useOpening(event, { running: selling && !event.waitingRoom, lookAgain });
  // The gate hears that a batch is gone for good, and tells everybody when the next one opens. The page's prices are from before that
  const isBehind =
    room !== null &&
    event.batches.length > 0 &&
    waitingRoom.opensAt !== null &&
    event.salesOpenAt === null &&
    event.nextTicketsAt === null;
  useEffect(() => {
    if (isBehind) {
      lookAgain(CROWD_MS);
    }
  }, [isBehind, lookAgain]);
  // A crowd that waits must not be a crowd at the API, so only those who had their turn ask it anything
  const waitsOutside = room !== null && step !== ROOM_STEP.INSIDE && step !== ROOM_STEP.OVER;
  // An extra: when it does not load, nobody is told
  const {
    data: own,
    error: ownError,
    reload: askMine,
  } = useMyTickets(viewer !== null && !waitsOutside);
  const mine = own ? mineAt(event.id, own.mine) : null;
  const holdEnds = mine?.hold?.expiresAt;
  const offset = own?.offset ?? 0;
  useEffect(() => {
    if (!holdEnds) {
      return;
    }
    const look = () => {
      setRefusal(null);
      void askMine();
    };
    const timer = setTimeout(look, Date.parse(holdEnds) - Date.now() - offset + A_MOMENT_MS);
    return () => clearTimeout(timer);
  }, [holdEnds, offset, askMine]);

  const { now } = event.waitingRoom ? waitingRoom : opening;
  // Whoever is inside while the last tickets of a batch are taken waits for them to come back
  const opensAt = event.waitingRoom
    ? (waitingRoom.opensAt ?? (step === ROOM_STEP.INSIDE ? event.nextTicketsAt : null))
    : opening.opensAt;
  const mayChoose = opensAt === null && (room === null || step === ROOM_STEP.INSIDE);
  const availability = follows ? latest : null;

  const isCalled = step === ROOM_STEP.CALLED;
  useEffect(() => {
    if (!isCalled) {
      return;
    }
    const { title } = document;
    document.title = `Your turn: ${event.name}`; // for someone who waits in another tab
    play(SOUND.BELL);
    return () => {
      document.title = title;
    };
  }, [isCalled, event.name]);

  // While a hold is being placed the buyer's own seats turn up as taken, which must not empty their selection.
  const stillFree =
    availability && !busy && !broughtFrom
      ? withoutTakenSeats(selection, (index) => isFreeAt(availability.seats, index))
      : null;
  if (stillFree) {
    setSelection(stillFree);
    setError(takenInWords(selection, stillFree, seatMap));
  }
  // Whoever comes back from signing in may still have their turn, and the room says so in a moment
  const mayStillBeTheirTurn = broughtFrom !== null && room !== null && waitingRoom.mayBeInside;
  if (
    (!mayChoose || !selling) &&
    !mayStillBeTheirTurn &&
    !busy &&
    (selection !== EMPTY_SELECTION || openSectionId !== null)
  ) {
    const lost = ticketCount(selection);
    if (lost > 0) {
      setError(letGoInWords(lost));
    }
    setSelection(EMPTY_SELECTION);
    setOpenSectionId(null);
  }

  const left = useMemo(
    () =>
      Object.fromEntries(
        event.sections.map((section) => {
          const rows = seatMap?.sections.find(({ id }) => id === section.id)?.rows;
          return [
            section.id,
            placesLeft(section, { availability, rows, mapFailed: mapError !== null, live }),
          ];
        }),
      ),
    [availability, seatMap, mapError, live, event.sections],
  );

  if (broughtFrom && availability && (seatMap || mapError)) {
    const fitted = fittedTo(selection, {
      isFree: (index) => isFreeAt(availability.seats, index),
      left: Object.fromEntries(
        Object.entries(left).map(([id, section]) => [id, section.left ?? 0]),
      ),
    });
    setBroughtFrom(null);
    if (fitted) {
      setSelection(fitted);
      setError(
        broughtFrom === PICKED_BEFORE.ON_OTHER_DATE
          ? fewerInWords(
              ticketCount(selection),
              ticketCount(fitted),
              formatDay(event.startsAt, event.venue.timezone),
            )
          : takenInWords(selection, fitted, seatMap),
      );
    }
  }

  const seatIsFree = useCallback(
    (index: number) => availability !== null && isFreeAt(availability.seats, index),
    [availability],
  );
  // Which seats are free is not known from the queue, so the map shows none as taken
  const isFree = follows ? seatIsFree : anySeat;
  const { seats: picked } = selection;
  const isSelected = useCallback((index: number) => picked.has(index), [picked]);
  const placed = useMemo(() => seatMap && placeSections(seatMap), [seatMap]);

  const openRows = seatMap?.sections.find((section) => section.id === openSectionId)?.rows ?? null;
  const openSection = openSectionId
    ? { id: openSectionId, rows: openRows, isFree, isSelected }
    : null;

  const summary = summarize(selection, event, seatMap);
  const totalMinor = totalNow(quote, selection, summary.totalMinor);
  const seen = useMemo(() => batchesShown(event, at), [event, at]);
  if (
    !busy &&
    !broughtFrom &&
    (priced.selection !== selection ||
      priced.count !== summary.count ||
      priced.totalMinor !== totalMinor ||
      priced.seen !== seen)
  ) {
    // Somebody who is about to press Hold must not miss that it costs more now
    if (
      priced.selection === selection &&
      priced.count === summary.count &&
      totalMinor > priced.totalMinor
    ) {
      setError(
        dearerInWords(
          { totalMinor, currency: summary.currency, over: overSince(event, priced.seen, at) },
          { count: summary.count, wasMinor: priced.totalMinor, seen: priced.seen },
        ),
      );
    }
    setPriced({ selection, count: summary.count, totalMinor, seen });
  }

  /** Back to the seats, with what they have picked. */
  const signInToHold = () => {
    keepForAfter(PICKED, {
      eventId: event.id,
      seats: [...selection.seats],
      quantities: selection.quantities,
      totalMinor,
      seen: [...seen],
    } satisfies Picked);
    router.push(signInPath(storeSlug, `${here}#sections`));
  };

  const hold = async () => {
    if (signedOut) {
      return signInToHold();
    }
    setBusy(true);
    setError(null);
    setRefusal(null);
    try {
      const generalAdmission = Object.entries(selection.quantities)
        .filter(([, quantity]) => quantity > 0)
        .map(([sectionId, quantity]) => ({ sectionId, quantity }));
      const seatIds = await seatIdsAt(storeSlug, event.id, seatMap, selection.seats);
      const { id, expiresAt } = await passing((solved) =>
        placeHold(
          storeSlug,
          event.id,
          {
            seatIds,
            generalAdmission,
            expectedTotalMinor: totalMinor,
            ...(fromExplore && { fromExplore }),
          },
          { admission: waitingRoom.admission, check: solved },
        ),
      );
      announceDone(HOLDING, holdSays(event, ticketCount(selection)), expiresAt);
      router.push(`/${storeSlug}/checkout/${id}`); // stays busy until the page changes
    } catch (failure) {
      setBusy(false);
      if (failure instanceof ApiError && failure.status === 401) {
        return signInToHold();
      }
      const code = (failure instanceof ApiError && failure.code) || '';
      if (TURN_OVER.has(code) && room !== null) {
        waitingRoom.endTurn();
      }
      if (code === HOLD_ERROR.SALES_NOT_OPEN) {
        waitingRoom.leaveTurn();
      }
      // The event as it is now says so itself
      if (CHANGED.has(code) || TURN_OVER.has(code)) {
        return lookAgain();
      }
      if (code === HOLD_ERROR.PRICE_CHANGED) {
        const change = (failure as ApiError).details as unknown as PriceChange;
        setQuote({ selection, totalMinor: change.totalMinor });
        setPriced({ ...priced, totalMinor: change.totalMinor });
        // The quote is for this choice alone. That a batch they saw is over, the live connection says to the whole crowd. Otherwise only the event knows what the other places cost now
        const isTold = change.over.some(({ id }) => seen.has(id));
        if (!isTold || !live) {
          lookAgain(isTold ? CROWD_MS : 0);
        }
        announceFailed(HOLDING, holdSays(event, 0), failure);
        return setError(
          dearerInWords(change, { count: summary.count, wasMinor: totalMinor, seen }),
        );
      }
      const { holdId } = failure instanceof ApiError ? failure.details : {};
      if (typeof holdId !== 'string') {
        const problem = whyNotHeld(failure, event);
        if (problem.hasMost) {
          setSelection(EMPTY_SELECTION);
          setOpenSectionId(null);
          if (room !== null) {
            waitingRoom.endTurn();
          }
          void askMine();
        }
        announceFailed(HOLDING, holdSays(event, 0), failure);
        return setError(problem);
      }
      setRefusal(messageOf(failure));
      void askMine();
    }
  };

  const change = (next: typeof selection) => {
    setError(null);
    setSelection(next);
  };

  // The clock stands still while nothing is counted down, and the event may have been asked for since
  const over = isOver(event, Math.max(now, Date.parse(event.now)));
  const going =
    !over && mine?.tickets[0]
      ? { lines: mine.tickets, href: `/${storeSlug}/tickets/${mine.tickets[0].id}` }
      : null;
  const held = mine?.hold ?? null;
  const batches = useMemo(() => batchLists(event, at), [event, at]);
  // The venue's map may be newer than this copy of its seats
  const shown = seatMap && !placed ? { ...event, hasMap: false } : event;
  return (
    <>
      <EventScreen
        storeSlug={storeSlug}
        storeName={storeName}
        event={shown}
        dates={dates && { ...dates, onChoose: (id) => onChoose(id, selection) }}
        signedOut={signedOut}
        signInHref={signInPath(storeSlug, here)}
        opensAt={opensAt}
        now={now}
        // Whether they have bought is known a moment after their turn, and "Your turn is over" should not blink first
        room={
          room && step === ROOM_STEP.OVER && viewer && !own && !ownError
            ? { ...room, step: { name: ROOM_STEP.ASKING } }
            : room
        }
        over={over ? { had: mine?.tickets.length ?? 0 } : null}
        email={viewer?.email ?? null}
        going={going}
        live={live}
        batches={batches}
        availability={left}
        map={seatMap && placed && { sections: placed, stage: seatMap.stage, isFree, isSelected }}
        mapError={mapError}
        onRetryMap={reloadMap}
        openSection={openSection}
        quantities={selection.quantities}
        selection={{ ...summary, totalMinor }}
        busy={busy}
        // Said at once, and by the way to those tickets as soon as that is known
        error={error ?? (held || !refusal ? null : { text: refusal })}
        activeHold={held && { href: `/${storeSlug}/checkout/${held.id}`, until: held.expiresAt }}
        // Also when they picked signed out, and only signing in showed that they hold some already
        holdRefused={refusal !== null || (!busy && ticketCount(selection) > 0)}
        onOpenSection={setOpenSectionId}
        onToggleSeat={(index) => {
          play(isSelected(index) ? SOUND.DROP : SOUND.SEAT);
          change(toggleSeat(selection, index, event.maxTicketsPerHold));
        }}
        onQuantity={(sectionId, quantity) =>
          change(setQuantity(selection, sectionId, quantity, event.maxTicketsPerHold))
        }
        onHold={() => void hold()}
        onReport={(report) => reportEvent(storeSlug, event.id, report)}
      />
      {check}
    </>
  );
};
