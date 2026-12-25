import Link from 'next/link';
import type { Icon } from '@/common/components/icons';

interface Tab {
  name: string;
  href: string;
  current: boolean;
  icon?: Icon;
}

/** A few words to choose between, kept in the address so that a choice can be shared and gone back from. */
export const Tabs = ({ label, tabs }: { label: string; tabs: Tab[] }) => {
  return (
    <nav aria-label={label} className="tabs">
      {tabs.map(({ name, href, current, icon: Icon }) => (
        <Link key={href} href={href} scroll={false} aria-current={current ? 'page' : undefined}>
          {Icon && <Icon />}
          {name}
        </Link>
      ))}
    </nav>
  );
};
