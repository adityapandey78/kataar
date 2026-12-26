import { useEffect, useRef } from 'react';
import { ListLink } from '@/modules/explore/components/list-link';
import { ANY, chooseCategory, sortedCategoryChoices } from '@/modules/explore/helpers/choices';
import type { ListControlProps } from '@/modules/explore/types/components';

export const CategoryRow = ({ filters, counts, onChange }: ListControlProps) => {
  const rowRef = useRef<HTMLUListElement>(null);
  // A type is none of them
  const chosen = filters.type ? null : (filters.category ?? ANY);
  useEffect(() => {
    const row = rowRef.current;
    const chosenTile = row?.querySelector<HTMLElement>('[aria-current]')?.parentElement;
    if (row && chosenTile) {
      // Not `scrollIntoView`, which would move the page as well
      row.scrollTo({
        left: chosenTile.offsetLeft - (row.clientWidth - chosenTile.offsetWidth) / 2,
      });
    }
  }, [chosen, counts]);

  const choices = sortedCategoryChoices(counts, filters.category);
  if (choices.length === 0) {
    return null;
  }
  return (
    <nav aria-label="Kinds of events">
      <ul ref={rowRef} className="explore-kinds">
        {choices.map(({ value, label, Icon }) => (
          <li key={value}>
            <ListLink
              to={chooseCategory(filters, value)}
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
