import type { Problems } from '@/modules/money/types/helpers';

export interface PayeeFieldsProps<T> {
  form: T;
  problems: Problems<T>;
  change(part: Partial<T>): void;
}
