import { type NextRequest, NextResponse } from 'next/server';
import { ROUTE } from '@/common/constants/routes';
import { exploreHref, readAddress } from '@/modules/explore/helpers/address';
import { writeFilters } from '@/modules/explore/helpers/search-params';

/**
 * Explore is one page behind many addresses. It gets what the address says as if it stood behind a `?`, so that somebody who chooses another
 * city stays on the same page, with the keyboard where it was. Every other way to write an address leads to the right one.
 */
export const proxy = ({ nextUrl }: NextRequest): NextResponse => {
  const filters = readAddress(nextUrl.pathname, Object.fromEntries(nextUrl.searchParams));
  if (!filters) {
    return NextResponse.next();
  } // Not a list. The router knows whether it is anything else
  const href = exploreHref(filters);
  if (href !== nextUrl.pathname + nextUrl.search) {
    return NextResponse.redirect(new URL(href, nextUrl), 308);
  }
  return NextResponse.rewrite(new URL(`${ROUTE.EXPLORE}?${writeFilters(filters)}`, nextUrl));
};

export const config = { matcher: '/explore/:path*' };
