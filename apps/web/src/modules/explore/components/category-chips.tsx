import Link from 'next/link';
import { EVENT_CATEGORIES } from '@kataar/shared';
import { Whole } from '@/common/components/icons';
import { CATEGORIES } from '@/common/constants/categories';
import { exploreHref } from '@/modules/explore/helpers/filters';
import type { Filters } from '@/modules/explore/types';

/** "Other" is where we put what fits nowhere, and nobody looks for that. */
const SHOWN = EVENT_CATEGORIES.filter((category) => category !== 'other');

/** Links, so that each category has an address a search engine and a new tab can open. */
export function CategoryChips({ filters, onChoose }: { filters: Filters; onChoose(next: Filters): void }) {
  return (
    <nav aria-label="Categories" className="explore-chips">
      <ul className="flex w-max gap-2 lg:w-auto lg:flex-wrap">
        {[null, ...SHOWN].map((category) => {
          const next = { ...filters, category };
          const Icon = category ? CATEGORIES[category].Icon : Whole;
          return (
            <li key={category}>
              <Link
                href={exploreHref(next)}
                prefetch={false}
                aria-current={filters.category === category ? 'true' : undefined}
                className="explore-chip"
                onClick={(event) => {
                  // A new tab or window is the browser's to open
                  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                  event.preventDefault();
                  event.currentTarget.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
                  if (filters.category !== category) onChoose(next);
                }}
              >
                <Icon className="size-4" />
                {category ? CATEGORIES[category].many : 'All'}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
