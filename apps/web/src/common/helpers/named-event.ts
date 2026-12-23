import { forgetInTab, keepInTab, keptInTab } from '@/common/helpers/tab-store';

const KEY = 'event-name';

/** What a visitor called their event before they had a store. It waits for the form in which they create it. */
export const keepEventName = (name: string) => (name ? keepInTab(KEY, name) : forgetInTab(KEY));
export const keptEventName = () => keptInTab(KEY) ?? '';
/** The next event is another one. */
export const forgetEventName = () => forgetInTab(KEY);
