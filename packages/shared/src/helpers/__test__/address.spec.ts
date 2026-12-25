import { describe, expect, it } from 'vitest';
import { PHONE_PATTERN } from '../../constants/organizer-profile.ts';
import { addressLine } from '../address.ts';

describe('an address in one line', () => {
  it.each([
    ['12, MG Road', 'Mumbai', '12, MG Road, Mumbai'],
    ['12, MG Road, mumbai 400001', 'Mumbai', '12, MG Road, mumbai 400001'],
    ['12, MG Road\n\nMumbai', 'Mumbai', '12, MG Road Mumbai'],
    [null, 'Mumbai', 'Mumbai'],
    ['12, MG Road', null, '12, MG Road'],
    [null, null, ''],
  ])('%j in %j', (address, city, line) => expect(addressLine({ address, city })).toBe(line));
});

describe('a phone number', () => {
  it.each([
    ['+91 98765 43210', true],
    ['(022) 5550-0100', true],
    ['(022) 12', false],
    ['--------', false],
    ['98765432', true],
    ['call me', false],
  ])('%s', (typed, fits) => expect(PHONE_PATTERN.test(typed)).toBe(fits));
});
