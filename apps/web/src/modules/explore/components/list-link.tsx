import Link from 'next/link';
import { exploreHref } from '@/modules/explore/helpers/address';
import { isForSearchEngines } from '@/modules/explore/helpers/search-engines';
import type { ListLinkProps } from '@/modules/explore/types/components';
import type { Filters } from '@/modules/explore/types/explore';

/** Without it a crawler asks for every kind of every search. */
export const getLinkRel = (to: Filters) => (isForSearchEngines(to, null) ? undefined : 'nofollow');

/** To another list. It changes this page, which shows at once, so the press stops here: `NavigationIndicator` would announce a way to another page. */
export const ListLink = ({ to, isChosen, className, onChange, children }: ListLinkProps) => (
  <Link
    href={exploreHref(to)}
    prefetch={false}
    rel={getLinkRel(to)}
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
