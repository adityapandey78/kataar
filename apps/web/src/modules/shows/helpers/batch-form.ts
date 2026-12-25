import {
  BATCH_CHANGE,
  BATCH_CHANGES,
  type BatchChange,
  hasOpenedOnline,
  type Json,
  MAX_BATCHES,
  MAX_TICKET_NAME,
  type TicketBatch,
} from '@kataar/shared';
import { formatCount, formatDayTime, formatPrice, plural } from '@/common/helpers/format';
import { momentAt, wallClock } from '@/common/helpers/wall-clock';
import { CURRENCY, minorToPrice, PRICE_RULE, priceToMinor } from '@/modules/shows/helpers/price';
import { PASSED } from '@/modules/shows/helpers/series-form';
import { wholeNumber } from '@/modules/shows/helpers/whole-number';

/** One batch as typed. Days and times by the clock at the venue. */
export interface BatchRow {
  /** Stays with the row when others come and go. */
  key: number;
  name: string;
  /** Not of the last one: that is the price of the ticket. */
  price: string;
  /** Empty: no number. */
  quantity: string;
  opensLater: boolean;
  opensDate: string | null;
  opensTime: string | null;
  ends: boolean;
  endsDate: string | null;
  endsTime: string | null;
  /** Only of one that is on sale: it is over as soon as this is saved. */
  endsNow?: boolean;
}

type Batch = Json<TicketBatch>;
/** As the API takes it from a form. */
export type ChangedBatch = Batch & { endsNow?: boolean };

/** Only what an organizer has set, whatever else is known of a batch. */
export const asSetUp = ({ name, priceMinor, opensAt, endsAt, quantity }: Batch): Batch => ({
  name,
  priceMinor,
  opensAt,
  endsAt,
  quantity,
});
const inMs = (time: string | null) => time && Date.parse(time);
/** Whether both lists say the same. One moment can be written in two ways. */
export const sameBatches = (some: Batch[], others: Batch[]): boolean => {
  const [one, other] = [some, others].map((batches) =>
    JSON.stringify(
      batches
        .map(asSetUp)
        .map((batch) => ({ ...batch, opensAt: inMs(batch.opensAt), endsAt: inMs(batch.endsAt) })),
    ),
  );
  return one === other;
};

export const START_AGAIN =
  'Press Cancel to see the batches as they are now, then change them again.';
const inWords = (names: string[]) => new Intl.ListFormat('en').format(names);

type Known = Batch & { mayChange: BatchChange };
/**
 * Why a form that was opened with `seen` cannot be saved any more: less can change `now`, and something typed for it would be lost. Null: it can. When it is another list
 * by now, a colleague has changed it, and `changeBatches` says that.
 */
export const lessInWords = (seen: Known[], now: Known[]): string | null => {
  if (!sameBatches(seen, now)) {
    return null;
  }
  const became = (what: BatchChange) =>
    now
      .filter(
        ({ mayChange }, index) =>
          mayChange === what &&
          BATCH_CHANGES.indexOf(what) < BATCH_CHANGES.indexOf(seen[index]!.mayChange),
      )
      .map(({ name }) => name);
  const [over, onSale, taken] = [
    became(BATCH_CHANGE.NOTHING),
    became(BATCH_CHANGE.QUANTITY_AND_END),
    became(BATCH_CHANGE.TIMES),
  ];
  if (over.length + onSale.length + taken.length === 0) {
    return null;
  }
  return [
    over.length > 0 &&
      `${inWords(over)} ${over.length === 1 ? 'has' : 'have'} opened or ended meanwhile.`,
    onSale.length > 0 &&
      `${inWords(onSale)} ${onSale.length === 1 ? 'is' : 'are'} on sale by now, so only its number of tickets and its end can change.`,
    taken.length > 0 && `Only the times of ${inWords(taken)} can change by now.`,
    START_AGAIN,
  ]
    .filter(Boolean)
    .join(' ');
};

/** What stays as it is while the others are changed. `names` of those of which nothing, or only the times, can change. */
export const staysInWords = (names: string[]) =>
  `${inWords(names)} ${names.length === 1 ? 'has' : 'have'} opened or ended, and ${names.length === 1 ? 'stays' : 'stay'} as buyers know ${names.length === 1 ? 'it' : 'them'}.`;
export const onSaleInWords = (names: string[]) =>
  `${inWords(names)} ${names.length === 1 ? 'is' : 'are'} on sale. The number of tickets and the end can change. The name and the price stay, because buyers know them.`;
export const onlyTimesInWords = (names: string[]) =>
  `Only the times of ${inWords(names)} can change. The rest stays, because somebody has tickets already or a later batch is over.`;

/** What a ticket and its event give its batches. */
export interface AroundBatches {
  /** In paise, or null while it is not a price. */
  lastPriceMinor: number | null;
  places: number;
  timezone: string;
  /** Between them online sales run. Null while that is not chosen. */
  salesOpen: number | null;
  salesEnd: number | null;
  now: number;
  /** On an event that is on sale, what of each row can still change. Left out: all of all. */
  changes?: BatchChange[];
  /** The batches that buyers can have now, by the key of their row. */
  onSale?: Map<number, BatchOnSale>;
}

export interface BatchOnSale {
  /** Sold or being paid for. */
  taken: number;
  /** As it is saved now. */
  endsAt: number | null;
}

/** Whether both are the same as far as a form can say: it knows no seconds. */
const isSameMinute = (one: number | null, other: number | null) =>
  one === other ||
  (one !== null && other !== null && Math.floor(one / 60_000) === Math.floor(other / 60_000));

const emptyRow = (key: number, name = ''): BatchRow => ({
  key,
  name,
  price: '',
  quantity: '',
  opensLater: false,
  opensDate: null,
  opensTime: null,
  ends: false,
  endsDate: null,
  endsTime: null,
});

/** What stands there when somebody starts to sell in batches. */
export const firstRows = (): BatchRow[] => [emptyRow(0, 'Early bird'), emptyRow(1, 'Regular')];

export const mayAddRow = (rows: BatchRow[]) => rows.length < MAX_BATCHES;
/** A new one comes before the last, which sells the rest. */
export const withRow = (rows: BatchRow[]): BatchRow[] =>
  rows.toSpliced(-1, 0, emptyRow(Math.max(...rows.map(({ key }) => key)) + 1));

/** The batches of all tickets with those of one changed. Null: it sells at one price again. */
export const edited = (
  all: Record<string, BatchRow[]>,
  id: string,
  edit: (rows: BatchRow[] | undefined) => BatchRow[] | null,
): Record<string, BatchRow[]> => {
  const { [id]: rows, ...others } = all;
  const next = edit(rows);
  return next ? { ...others, [id]: next } : others;
};

/** The errors below `prefix`, by what stands after it. */
export const under = (errors: Record<string, string>, prefix: string): Record<string, string> =>
  Object.fromEntries(
    Object.entries(errors).flatMap(([field, words]) =>
      field.startsWith(prefix) ? [[field.slice(prefix.length), words]] : [],
    ),
  );

const opensOf = ({ opensLater, opensDate, opensTime }: BatchRow, timezone: string) =>
  opensLater && opensDate && opensTime ? momentAt(opensDate, opensTime, timezone) : null;
const endsOf = ({ ends, endsDate, endsTime }: BatchRow, timezone: string) =>
  ends && endsDate && endsTime ? momentAt(endsDate, endsTime, timezone) : null;

/** What is wrong, by row and field, as in "2.price". The rules of the API, said beside the field that breaks them. */
export const batchErrors = (
  rows: BatchRow[],
  {
    lastPriceMinor,
    places,
    timezone,
    salesOpen,
    salesEnd,
    now,
    changes = [],
    onSale,
  }: AroundBatches,
): Record<string, string> => {
  const errors: Record<string, string> = {};
  const names = new Set<string>();
  let dearest = 0;
  let counted = 0;
  for (const [index, row] of rows.entries()) {
    const isLast = index === rows.length - 1;
    const mayChange = changes[index] ?? BATCH_CHANGE.ALL;
    const isTyped = (field: string) => mayBeTyped(mayChange, field);
    const saved = onSale?.get(row.key);
    const wrong = (field: string, words: string) => {
      if (isTyped(field)) {
        errors[`${row.key}.${field}`] ??= words;
      }
    };
    const hasPassed = (moment: number) => moment <= now;
    // Once online sales are over nothing has to fit before their end: a later date may open them again
    const isAfterSales = (moment: number) =>
      salesEnd !== null && salesEnd > now && moment >= salesEnd;
    // As in the API: one on sale that has a number can sell out long before its end, and none on sale stands in the way of one that has only its times left to change
    const ahead = rows
      .slice(0, index)
      .filter(
        ({ quantity }, before) =>
          !hasOpenedOnline(changes[before] ?? BATCH_CHANGE.ALL) ||
          (!quantity.trim() && mayChange === BATCH_CHANGE.ALL),
      );
    const lastOpening = Math.max(0, ...ahead.flatMap((one) => opensOf(one, timezone) ?? []));

    const name = row.name.trim();
    if (!name || name.length > MAX_TICKET_NAME) {
      wrong('name', 'Name this batch.');
    } else if (names.has(name.toLowerCase())) {
      wrong('name', 'Another batch has this name.');
    }
    names.add(name.toLowerCase());

    const price = isLast ? lastPriceMinor : priceToMinor(row.price);
    if (!isLast && !row.price.trim()) {
      wrong('price', 'Type a price.');
    } else if (!isLast && price === null) {
      wrong('price', PRICE_RULE);
    } else if (price !== null && price < dearest) {
      wrong(
        'price',
        isLast
          ? 'The price of this ticket is lower than that of a batch before it. Prices never fall.'
          : 'Lower than the batch before it. Prices never fall.',
      );
    }
    dearest = Math.max(dearest, price ?? 0);

    const opens = opensOf(row, timezone);
    if (row.opensLater && !row.opensDate) {
      wrong('opensDate', 'Choose the day it opens.');
    }
    if (row.opensLater && !row.opensTime) {
      wrong('opensTime', 'Choose the time it opens.');
    }
    if (opens !== null) {
      if (hasPassed(opens)) {
        wrong('opensTime', PASSED);
      } else if (opens <= lastOpening) {
        wrong('opensTime', 'The batch before it opens later than this.');
      } else if (isAfterSales(opens)) {
        wrong('opensTime', 'Online sales are over by then.');
      }
    }
    // The last one sells the rest: no number, no end
    if (isLast) {
      break;
    }

    const quantity = wholeNumber(row.quantity, places);
    counted += quantity ?? 0;
    if (saved && !row.quantity.trim()) {
      wrong('quantity', 'Type how many.');
    } else if (saved && quantity !== null && quantity < saved.taken) {
      wrong(
        'quantity',
        `${formatCount(saved.taken)} are sold or being paid for, so it cannot have fewer.`,
      );
    } else if (!row.quantity.trim() && !row.ends) {
      wrong(
        'quantity',
        'Type how many, or set when it ends. Otherwise the next batch never opens.',
      );
    } else if (row.quantity.trim() && quantity === null) {
      wrong('quantity', `Use a number from 1 to ${formatCount(places)}.`);
    } else if (quantity !== null && counted >= places) {
      wrong(
        'quantity',
        `That is ${plural(counted, 'ticket')} in batches, and there are ${plural(places, 'place')}. Leave some for the last batch.`,
      );
    }

    if (row.endsNow) {
      continue;
    }
    const ends = endsOf(row, timezone);
    if (saved && isSameMinute(ends, saved.endsAt)) {
      continue;
    }
    if (row.ends && !row.endsDate) {
      wrong('endsDate', 'Choose the day it ends.');
    }
    if (row.ends && !row.endsTime) {
      wrong('endsTime', 'Choose the time it ends.');
    }
    if (ends !== null) {
      // Whatever has to be over before it can sell
      const before = Math.max(
        lastOpening,
        opens ?? 0,
        ...ahead.flatMap((one) => endsOf(one, timezone) ?? []),
      );
      if (hasPassed(ends)) {
        wrong('endsTime', PASSED);
      } else if (ends <= before) {
        wrong('endsTime', 'It would be over before it opens. Choose a later end.');
      } else if (salesOpen !== null && ends <= salesOpen) {
        wrong('endsTime', 'It ends before sales open.');
      } else if (isAfterSales(ends)) {
        wrong('endsTime', 'Online sales are over by then.');
      }
    }
  }
  return errors;
};

/** What nobody can type cannot be wrong either: Save would do nothing, and nobody would see why. */
const mayBeTyped = (change: BatchChange, field: string): boolean => {
  switch (change) {
    case BATCH_CHANGE.NOTHING:
      return false;
    case BATCH_CHANGE.QUANTITY_AND_END:
      return field === 'quantity' || field.startsWith('ends');
    case BATCH_CHANGE.TIMES:
      return field.startsWith('opens') || field.startsWith('ends');
    case BATCH_CHANGE.ALL:
      return true;
  }
};

/** What could not be typed goes back exactly as it came. `typed` is what the form says, and `saved` what the API has said. */
export const asItStays = (
  typed: ChangedBatch,
  saved: (Batch & { mayChange: BatchChange }) | undefined,
): ChangedBatch => {
  switch (saved?.mayChange) {
    case undefined: // a new one
    case BATCH_CHANGE.ALL:
      return typed;
    case BATCH_CHANGE.TIMES:
      return { ...asSetUp(saved), opensAt: typed.opensAt, endsAt: typed.endsAt };
    case BATCH_CHANGE.QUANTITY_AND_END: {
      const [typedEnd, savedEnd] = [typed.endsAt, saved.endsAt].map((end) =>
        end === null ? null : Date.parse(end),
      ) as [number | null, number | null];
      const endsAt = isSameMinute(typedEnd, savedEnd) ? saved.endsAt : typed.endsAt;
      return {
        ...asSetUp(saved),
        quantity: typed.quantity,
        endsAt,
        ...(typed.endsNow && { endsNow: true }),
      };
    }
    case BATCH_CHANGE.NOTHING:
      return asSetUp(saved);
  }
};

const iso = (moment: number | null) => (moment === null ? null : new Date(moment).toISOString());

/** As the API takes them. Only for rows without errors. */
export const batchesToSend = (
  rows: BatchRow[],
  lastPriceMinor: number,
  timezone: string,
): ChangedBatch[] =>
  rows.map((row, index) => {
    const batch = { name: row.name.trim(), opensAt: iso(opensOf(row, timezone)) };
    if (index === rows.length - 1) {
      return { ...batch, priceMinor: lastPriceMinor, endsAt: null, quantity: null };
    }
    return {
      ...batch,
      priceMinor: priceToMinor(row.price)!,
      endsAt: iso(endsOf(row, timezone)),
      quantity: wholeNumber(row.quantity, Number.MAX_SAFE_INTEGER),
      ...(row.endsNow && { endsNow: true }),
    };
  });

/** The other way round. */
export const rowsFrom = (batches: Batch[], timezone: string): BatchRow[] =>
  batches.map(({ name, priceMinor, opensAt, endsAt, quantity }, key) => {
    const [opens, ends] = [opensAt, endsAt].map((moment) =>
      moment ? wallClock(moment, timezone) : null,
    );
    return {
      key,
      name,
      price: minorToPrice(priceMinor),
      quantity: quantity === null ? '' : String(quantity),
      opensLater: opensAt !== null,
      opensDate: opens?.date ?? null,
      opensTime: opens?.time ?? null,
      ends: endsAt !== null,
      endsDate: ends?.date ?? null,
      endsTime: ends?.time ?? null,
    };
  });

/** "Early bird: ₹1,999, 500 tickets. Then Regular: ₹2,799.", for whoever checks what they set up. */
export const batchesInWords = (batches: Batch[], timezone: string): string =>
  batches
    .map(({ name, priceMinor, opensAt, endsAt, quantity }, index) => {
      const about = [
        formatPrice(priceMinor, CURRENCY),
        opensAt && `from ${formatDayTime(opensAt, timezone)}`,
        quantity !== null && plural(quantity, 'ticket'),
        endsAt && `until ${formatDayTime(endsAt, timezone)}`,
      ];
      return `${index > 0 ? 'Then ' : ''}${name}: ${about.filter(Boolean).join(', ')}.`;
    })
    .join(' ');
