import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { exploreHref } from '@/modules/explore/helpers/address';
import { ANY, categoryRow, ofCategory } from '@/modules/explore/helpers/choices';
import { isForSearchEngines } from '@/modules/explore/helpers/search-engines';
import type { Counts, Filters } from '@/modules/explore/types';

interface Props {
  filters: Filters;
  counts: Counts | null;
  onChange(next: Filters): void;
}

/** Every kind that is on, a press away. The title offers the same, but not everybody thinks of pressing a title. */
export function CategoryRow({ filters, counts, onChange }: Props) {
  const row = useRef<HTMLUListElement>(null);
  // A type is none of them
  const chosen = filters.type ? null : (filters.category ?? ANY);
  useEffect(() => {
    const tile = row.current?.querySelector<HTMLElement>('[aria-current]')?.parentElement;
    // Not `scrollIntoView`, which would move the page as well
    if (tile) row.current!.scrollTo({ left: tile.offsetLeft - (row.current!.clientWidth - tile.offsetWidth) / 2 });
  }, [chosen, counts]);

  const kinds = categoryRow(counts, filters.category);
  if (kinds.length === 0) return null;
  return (
    <nav aria-label="Kinds of events">
      <ul ref={row} className="explore-kinds">
        {kinds.map(({ value, label, Icon }) => {
          const next = ofCategory(filters, value);
          return (
            <li key={value}>
              <Link
                href={exploreHref(next)}
                prefetch={false}
                // Else a crawler asks for every kind of every search
                rel={isForSearchEngines(next, null) ? undefined : 'nofollow'}
                aria-current={value === chosen ? 'page' : undefined}
                className="explore-kind"
                // A change of this page, which shows at once, and not a way to another one, which `Going` would announce
                onClick={(event) => event.stopPropagation()}
                onNavigate={(event) => {
                  event.preventDefault();
                  onChange(next);
                }}
              >
                {Icon && <Icon className="size-6" />}
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
