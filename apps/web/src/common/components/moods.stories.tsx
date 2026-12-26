import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { MarkIcon } from '@/common/components/moods';
import type { Mark } from '@/common/types/components';

export default { title: 'Moods' } satisfies Meta;

const FACES: [Mark, string][] = [
  ['joy', 'It is yours, it is live'],
  ['welcome', 'Come in'],
  ['nod', 'Done as you asked'],
  ['safe', 'You are protected'],
  ['farewell', 'You let something go'],
  ['patience', 'Your place is kept'],
  ['oops', 'Our fault'],
  ['pity', 'You just missed it'],
];
const SIGNS: [Mark, string][] = [
  ['alert', 'It did not work'],
  ['money', 'Money'],
  ['refund', 'Money goes back'],
  ['person', 'Somebody left the team'],
  ['mail', 'An invitation'],
  ['sales', 'Sales closed'],
  ['time', 'The time is short'],
  ['note', 'Good to know'],
];

const Row = ({ title, marks }: { title: string; marks: [Mark, string][] }) => (
  <section>
    <h2 className="text-2xl font-bold">{title}</h2>
    <ul className="mt-5 grid grid-cols-2 gap-x-6 gap-y-8 lg:grid-cols-4">
      {marks.map(([mark, meaning]) => (
        <li key={mark}>
          <span className="grid size-24 place-items-center rounded-xl bg-ink text-canvas *:size-14">
            <MarkIcon mark={mark} />
          </span>
          <p className="mt-3 font-bold">{mark}</p>
          <p className="text-mute">{meaning}</p>
        </li>
      ))}
    </ul>
  </section>
);

export const Moods: StoryObj = {
  render: () => (
    <div className="grid gap-14">
      <Row title="Faces, for news about you" marks={FACES} />
      <Row title="Signs, for money and other people" marks={SIGNS} />
    </div>
  ),
};
