import type { ReactNode } from 'react';
import type { ActionMessages } from '@/common/types/helpers';
import type { WebhookValues } from '@/modules/settings/types/services';

export interface SettingsFormProps {
  buttonLabel: string;
  messages: ActionMessages;
  resetsAfterSave?: boolean;
  onSave(values: FormData): Promise<unknown>;
  children: ReactNode;
}

export interface WebhookFormProps {
  buttonLabel: string;
  getMessages(host: string): ActionMessages;
  initialValues: WebhookValues;
  urlHint?: string;
  takesFocus?: boolean;
  onSave(values: WebhookValues): Promise<unknown>;
  children?: ReactNode;
}
