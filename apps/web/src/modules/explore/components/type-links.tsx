import { ListLink } from '@/modules/explore/components/list-link';
import { typeChoices } from '@/modules/explore/helpers/filter-choices';
import { findListCategory } from '@/modules/explore/helpers/filters';
import type { ListControlProps } from '@/modules/explore/types/components';

export const TypeLinks = ({ filters, counts, onChange }: ListControlProps) => {
  const types = typeChoices(filters, counts);
  if (types.length === 0) {
    return null;
  }
  const links = [
    { label: 'All', to: { ...filters, category: findListCategory(filters), type: null } },
    ...types.map(({ type, label }) => ({ label, to: { ...filters, category: null, type } })),
  ];
  return (
    <nav aria-label="Types" className="mt-4">
      <ul className="explore-types">
        {links.map(({ label, to }) => (
          <li key={label}>
            <ListLink
              to={to}
              isChosen={to.type === filters.type}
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
