import Link from 'next/link';

interface Tab {
  name: string;
  href: string;
  current: boolean;
}

/** A few words to choose between, kept in the address so that a choice can be shared and gone back from. */
export function Tabs({ label, tabs }: { label: string; tabs: Tab[] }) {
  return (
    <nav aria-label={label} className="tabs">
      {tabs.map(({ name, href, current }) => (
        <Link key={href} href={href} scroll={false} aria-current={current ? 'page' : undefined}>
          {name}
        </Link>
      ))}
    </nav>
  );
}
