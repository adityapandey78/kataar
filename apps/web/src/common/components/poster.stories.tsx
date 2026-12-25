import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { BlankPoster, Poster } from '@/common/components/poster';

export default { title: 'Posters' } satisfies Meta;

const EVENTS = {
  midnight: 'Midnight Qawwali',
  vinyl: 'Vinyl Night',
  final: 'City Cup Final',
  open: 'Open Mic',
  monsoon: 'Monsoon Ragas',
  puppets: 'Shadow Theatre',
  print: 'Learn to Print',
};

export const Posters: StoryObj = {
  render: () => (
    <div className="grid grid-cols-2 gap-5 lg:grid-cols-4">
      {Object.entries(EVENTS).map(([seed, name]) => (
        <Poster key={seed} seed={seed} name={name} className="aspect-[4/5]" />
      ))}
      <BlankPoster className="aspect-[4/5]" />
    </div>
  ),
};
