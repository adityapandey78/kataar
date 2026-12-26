import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useEffect, useState } from 'react';
import { Empty } from '@/common/components/empty';
import { SearchField } from '@/common/components/field';
import { type IconName, Icons, MEANINGS } from '@/stories/icon-names';
import '@/stories/stories.css';

export default { title: 'Icons' } satisfies Meta;

const SAID_MS = 1_500;
const SIZES = [48, 24, 20, 16];

export const All: StoryObj = {
  render: () => {
    const [search, setSearch] = useState('');
    const [copied, setCopied] = useState<{ name: IconName; worked: boolean } | null>(null);
    useEffect(() => {
      if (!copied) {
        return;
      }
      const timer = setTimeout(() => setCopied(null), SAID_MS);
      return () => clearTimeout(timer);
    }, [copied]);
    const words = search.trim().toLowerCase();
    const found = Object.entries(MEANINGS)
      .map(([group, icons]) => ({
        group,
        icons: (Object.entries(icons) as [IconName, string][]).filter((icon) =>
          icon.join(' ').toLowerCase().includes(words),
        ),
      }))
      .filter(({ icons }) => icons.length > 0);
    const copy = (name: IconName) =>
      navigator.clipboard.writeText(name).then(
        () => setCopied({ name, worked: true }),
        () => setCopied({ name, worked: false }),
      );
    const saysOf = (name: IconName, meaning: string) => {
      if (copied?.name !== name) {
        return meaning;
      }
      return copied.worked ? 'Name copied' : `Not copied. Its name is ${name}`;
    };
    return (
      <>
        <h1 className="display story-title">Our icons</h1>
        <p className="story-lead text-mute">
          {Object.keys(Icons).length} drawings, at 48, 24, 20 and 16 pixels. Each stands for one
          thing everywhere. Press one to copy its name.
        </p>
        <div className="icons-search">
          <SearchField
            label="Search"
            placeholder="Refund, phone, music"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onClear={() => setSearch('')}
          />
        </div>
        <output className="sr-only">{copied?.worked && `${copied.name} copied`}</output>
        {found.map(({ group, icons }) => (
          <section key={group} className="icons-group">
            <h2 className="text-2xl font-bold">{group}</h2>
            <ul>
              {icons.map(([name, meaning]) => {
                const Icon = Icons[name];
                return (
                  <li key={name}>
                    <button type="button" className="icons-one" onClick={() => void copy(name)}>
                      <span className="icons-sizes">
                        {SIZES.map((size) => (
                          <span key={size} style={{ width: size, height: size }}>
                            <Icon className="size-full" />
                          </span>
                        ))}
                      </span>
                      <strong>{name}</strong>
                      <span className={copied?.name === name ? 'font-bold' : 'text-mute'}>
                        {saysOf(name, meaning)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        {found.length === 0 && (
          <div className="icons-group">
            <Empty title="No icon matches that" reason="gap" />
          </div>
        )}
      </>
    );
  },
};
