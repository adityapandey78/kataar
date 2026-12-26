import { formatDay } from '@/common/helpers/format';
import type { ShowName } from '@/common/types/services';

/** For the filter over a list of orders or money. */
export const toEventOptions = (shows: ShowName[]) => [
  { value: '', label: 'Every event' },
  ...shows.map(({ id, name, startsAt, timezone }) => ({
    value: id,
    label: name,
    note: formatDay(startsAt, timezone),
  })),
];
