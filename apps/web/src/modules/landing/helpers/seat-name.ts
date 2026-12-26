import type { Seat } from '@/modules/landing/types/components';

export const nameSeat = ({ row, number }: Pick<Seat, 'row' | 'number'>): string =>
  `Row ${row}, seat ${number}`;
