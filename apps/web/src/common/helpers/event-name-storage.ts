import { removeFromTab, saveInTab, readFromTab } from '@/common/helpers/tab-storage';

const KEY = 'event-name';

export const saveEventName = (name: string) => (name ? saveInTab(KEY, name) : removeFromTab(KEY));
export const readEventName = () => readFromTab(KEY) ?? '';
export const forgetEventName = () => removeFromTab(KEY);
