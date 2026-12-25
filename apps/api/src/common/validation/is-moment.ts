import { isISO8601, ValidateBy } from 'class-validator';

const EARLIEST = Date.UTC(1970, 0);
/** A year before the last that Postgres reads this way, so that a query can add hours or days to it. */
const LATEST = Date.UTC(9999, 0);

/** A moment both JavaScript and Postgres can read. ISO 8601 also allows week dates, bare hours and the year 0, which one of them cannot. */
export const IsMoment = () =>
  ValidateBy({
    name: 'isMoment',
    validator: {
      validate: (value: unknown) => {
        if (!isISO8601(value, { strict: true, strictSeparator: true })) {
          return false;
        }
        const moment = Date.parse(value as string);
        return moment >= EARLIEST && moment < LATEST;
      },
      defaultMessage: () => '$property must be a date and time like 2027-01-15T14:30:00Z',
    },
  });
