import { useEffect, useRef } from 'react';
import { ListLink } from '@/modules/explore/components/list-link';
import { ANY, categoryRow, ofCategory } from '@/modules/explore/helpers/choices';
import type { Counts, Filters } from '@/modules/explore/types';

interface Props {
  filters: Filters;
  counts: Counts | null;
  onChange(next: Filters): void;
}

/** Every kind that is on, a press away. The title offers the same, but not everybody thinks of pressing a title. */
export const CategoryRow = ({ filters, counts, onChange }: Props) => {
  const row = useRef<HTMLUListElement>(null);
  // A type is none of them
  const chosen = filters.type ? null : (filters.category ?? ANY);
  useEffect(() => {
    const tile = row.current?.querySelector<HTMLElement>('[aria-current]')?.parentElement;
    // Not `scrollIntoView`, which would move the page as well
    if (tile) {
      row.current!.scrollTo({
        left: tile.offsetLeft - (row.current!.clientWidth - tile.offsetWidth) / 2,
      });
    }
  }, [chosen, counts]);

  const kinds = categoryRow(counts, filters.category);
  if (kinds.length === 0) {
    return null;
  }
  return (
    <nav aria-label="Kinds of events">
      <ul ref={row} className="explore-kinds">
        {kinds.map(({ value, label, Icon }) => (
          <li key={value}>
            <ListLink
              to={ofCategory(filters, value)}
              isChosen={value === chosen}
              className="explore-kind"
              onChange={onChange}
            >
              {Icon && <Icon className="size-6" />}
              {label}
            </ListLink>
          </li>
        ))}
      </ul>
    </nav>
  );
};
