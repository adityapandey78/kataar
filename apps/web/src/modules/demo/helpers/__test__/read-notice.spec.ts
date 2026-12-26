import { expect, it } from 'vitest';
import { readNotice } from '@/modules/demo/helpers/read-notice';

const withCookies = (values: Record<string, string>) =>
  readNotice({
    get: (name) => {
      const key = typeof name === 'string' ? name : name.name;
      return key in values ? { name: key, value: values[key]! } : undefined;
    },
  });

it('tells a stranger what a buyer is told, in full and in the strip', () => {
  expect(withCookies({})).toEqual({ side: 'buyer', seen: [], isStripClosed: false });
});

it('remembers whose popup was closed, and that the strip was', () => {
  expect(
    withCookies({
      'kataar-demo-side': 'organizer',
      'kataar-demo-seen': 'buyer.somebody',
      'kataar-demo-strip-closed': '1',
    }),
  ).toEqual({ side: 'organizer', seen: ['buyer'], isStripClosed: true });
});
