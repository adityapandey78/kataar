import type { CSSProperties } from 'react';
import Link from 'next/link';
import { plural } from '@/common/helpers/format';
import { inkOn, LABEL_PALETTES } from '@/common/helpers/poster-seed';
import { Shelf } from '@/modules/explore/components/shelf';
import { LIST_ID } from '@/modules/explore/constants/page';
import { exploreHref } from '@/modules/explore/helpers/address';
import { buildTiles } from '@/modules/explore/helpers/tiles';
import type { TileShelfProps } from '@/modules/explore/types/components';

export const TileShelf = ({ filters, counts }: TileShelfProps) => {
  const tiles = buildTiles(filters, counts);
  if (tiles.length === 0) {
    return null;
  }
  const isByCity = filters.city === null;
  return (
    <Shelf
      title={isByCity ? 'By city' : 'By kind'}
      subtitle={isByCity ? 'Where most is on' : 'What there is most of here'}
      href={`#${LIST_ID}`}
      linkText="Everything, by date"
    >
      <ul className="explore-tiles">
        {tiles.map(({ name, events, filters: tileFilters }, index) => (
          <li key={name} className="min-w-0">
            <Link
              href={exploreHref(tileFilters)}
              className="explore-tile"
              style={getTileStyle(name, index)}
            >
              <span className="explore-tile-name">{name}</span>
              <span className="figures font-semibold">{plural(events, 'event')}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Shelf>
  );
};

/** The longest word sets the size of the letters, so that none is broken. Two tiles beside each other differ in ink. */
const getTileStyle = (name: string, index: number) => {
  const palette = LABEL_PALETTES[index % LABEL_PALETTES.length]!;
  const letters = Math.max(...name.split(' ').map(({ length }) => length));
  return {
    '--tile': palette.ground,
    '--tile-ink': inkOn(palette),
    '--letters': letters,
  } as CSSProperties;
};
