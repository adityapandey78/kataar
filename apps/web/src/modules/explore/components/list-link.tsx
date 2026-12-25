import Link from 'next/link';
import type { ReactNode } from 'react';
import { exploreHref } from '@/modules/explore/helpers/address';
import { isForSearchEngines } from '@/modules/explore/helpers/search-engines';
import type { Filters } from '@/modules/explore/types';

interface Props {
  to: Filters;
  isChosen: boolean;
  className: string;
  onChange(next: Filters): void;
  children: ReactNode;
}

/** Else a crawler asks for every kind of every search. */
export const relOf = (to: Filters) => (isForSearchEngines(to, null) ? undefined : 'nofollow');

/** To another list. It changes this page, which shows at once, and is no way to another one, which `Going` would announce. */
export const ListLink = ({ to, isChosen, className, onChange, children }: Props) => (
  <Link
    href={exploreHref(to)}
    prefetch={false}
    rel={relOf(to)}
    aria-current={isChosen ? 'page' : undefined}
    className={className}
    onClick={(event) => event.stopPropagation()}
    onNavigate={(event) => {
      event.preventDefault();
      onChange(to);
    }}
  >
    {children}
  </Link>
);
