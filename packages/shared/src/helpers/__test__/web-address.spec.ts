import { describe, expect, it } from 'vitest';
import { isWebAddress } from '../web-address.ts';

describe('isWebAddress', () => {
  it.each([
    'https://chai.example',
    'HTTPS://chai.example/tea?from=kataar',
    'https://xn--11b4c3d.example',
  ])('takes %s', (address) => expect(isWebAddress(address)).toBe(true));

  it.each([
    '',
    'chai.example',
    'http://chai.example',
    'javascript:alert(1)',
    'https:chai.example',
    ' https://chai.example',
    'https://chai.example/a b',
    'https://localhost',
    'https://',
    'https://me:secret@chai.example',
    'https://me@chai.example',
  ])('refuses "%s"', (address) => expect(isWebAddress(address)).toBe(false));
});
