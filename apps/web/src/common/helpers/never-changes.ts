/** For `useSyncExternalStore`: what only the browser knows, and what stays as it is while the page is open. */
export const neverChanges = () => () => undefined;
