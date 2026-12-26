import { expect, it } from 'vitest';
import { groupSectionsByPrice } from '@/modules/shows/helpers/price-groups';

const section = (name: string, ticketType: string, priceMinor: number) => ({
  id: name,
  name,
  kind: 'reserved' as const,
  ticketType,
  priceMinor,
  currency: 'INR',
  capacity: 10,
  sold: 4,
  held: 1,
  available: 5,
});

it('puts sections with the same ticket together, the dearest first, and adds them up', () => {
  const groups = groupSectionsByPrice([
    section('Back', 'Standard', 90_000),
    section('Left', 'Gold', 250_000),
    section('Right', 'Gold', 250_000),
  ]);
  expect(
    groups.map(({ ticketType, sections }) => [ticketType, sections.map(({ name }) => name)]),
  ).toEqual([
    ['Gold', ['Left', 'Right']],
    ['Standard', ['Back']],
  ]);
  expect(groups[0]).toMatchObject({ capacity: 20, sold: 8, held: 2, available: 10 });
});
