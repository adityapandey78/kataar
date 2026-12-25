import { ListLink } from '@/modules/explore/components/list-link';
import { categoryOfPage } from '@/modules/explore/helpers/filters';
import { typeChoices } from '@/modules/explore/helpers/page';
import type { Counts, Filters } from '@/modules/explore/types';

interface Props {
  filters: Filters;
  counts: Counts | null;
  onChange(next: Filters): void;
}

/** What there is within a category, when there is enough of it. */
export const TypeWords = ({ filters, counts, onChange }: Props) => {
  const types = typeChoices(filters, counts);
  if (types.length === 0) {
    return null;
  }
  const words = [
    { label: 'All', next: { ...filters, category: categoryOfPage(filters), type: null } },
    ...types.map(({ type, label }) => ({ label, next: { ...filters, category: null, type } })),
  ];
  return (
    <nav aria-label="Types" className="mt-4">
      <ul className="explore-types">
        {words.map(({ label, next }) => (
          <li key={label}>
            <ListLink
              to={next}
              isChosen={next.type === filters.type}
              className="explore-type"
              onChange={onChange}
            >
              {label}
            </ListLink>
          </li>
        ))}
      </ul>
    </nav>
  );
};
