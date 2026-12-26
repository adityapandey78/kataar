import type { NextRequest } from 'next/server';
import { enter, SIDE } from '@kataar/demo';
import { storeSlugProblem } from '@kataar/shared';
import { BUYER_HOMES, ORGANIZER_HOMES, pathWithin } from '@/common/helpers/sign-in-path';

/** Where the demo begins: `/demo/buyer` and `/demo/organizer`, and `?next=` for a page of that side. */
export const GET = async (
  request: NextRequest,
  { params }: { params: Promise<{ side: string }> },
): Promise<Response> => {
  const { side: asked } = await params;
  const side = Object.values(SIDE).find((known) => known === asked);
  const next = request.nextUrl.searchParams.get('next');
  const store = request.nextUrl.searchParams.get('store');
  // Our links look ahead at where they lead, which must not sign anybody in
  const mode = request.headers.get('sec-fetch-mode');
  if (mode !== null && mode !== 'navigate') {
    return new Response(null, { status: 204 });
  }
  switch (side) {
    case undefined:
      // Both doors are there
      return new Response(null, { status: 303, headers: { location: '/' } });
    case SIDE.BUYER:
      return enter(
        side,
        store && !storeSlugProblem(store)
          ? pathWithin([`/${store}`], next)
          : pathWithin(BUYER_HOMES, next),
      );
    case SIDE.ORGANIZER:
      return enter(side, pathWithin(ORGANIZER_HOMES, next));
  }
};
