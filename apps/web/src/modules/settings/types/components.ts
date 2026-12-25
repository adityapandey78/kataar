import type { ReactNode } from 'react';
import type { Says } from '@/common/types/helpers';
import type { WebhookValues } from '@/modules/settings/types/services';

export interface SettingsFormProps {
  button: string;
  says: Says;
  /** Empties the fields afterwards: for passwords. */
  clear?: boolean;
  onSave(values: FormData): Promise<unknown>;
  children: ReactNode;
}

export interface WebhookFormProps {
  button: string;
  says(host: string): Says;
  values: WebhookValues;
  /** About the address. */
  hint?: string;
  /** Takes the keyboard: the form was just asked for. */
  focus?: boolean;
  onSave(values: WebhookValues): Promise<unknown>;
  /** Stands beside the button. */
  children?: ReactNode;
}
