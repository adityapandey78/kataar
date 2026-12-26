import { COOKIE_SECONDS, type Side, SIDE_COOKIE } from './constants/demo.ts';

/** Signs in as the person of that side, and goes on to `path`. */
export const enter = (side: Side, path: string): Response =>
  new Response(null, {
    status: 303,
    headers: {
      location: path,
      'set-cookie': `${SIDE_COOKIE}=${side}; Path=/; Max-Age=${COOKIE_SECONDS}; SameSite=Lax; HttpOnly`,
    },
  });
