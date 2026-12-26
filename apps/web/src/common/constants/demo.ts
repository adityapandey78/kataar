/**
 * The website without a server of ours: `@kataar/demo` answers it from saved files. `next.config.ts` puts the value in when the website
 * is built, so nothing of the demo is in any other build.
 */
export const IS_DEMO = process.env.DEMO === '1';

/** Nobody has a password in the demo. Each signs in as a person of that side. */
export const DEMO_DOOR = { BUYER: '/demo/buyer', ORGANIZER: '/demo/organizer' } as const;

/** There, everybody who runs events is Meera, whose store is open already. */
export const OPEN_STORE_LABEL = IS_DEMO ? 'Try a store' : 'Open your store';
