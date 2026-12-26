import type { Money } from '@/common/types/services';
import type { FieldErrors } from '@/modules/money/types/helpers';

export interface PayeeFieldsProps<T> {
  form: T;
  errors: FieldErrors<T>;
  onChange(part: Partial<T>): void;
}

export type ShowMoney = Money['shows'][number] & {
  tickets?: number;
};
