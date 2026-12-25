import { describe, expect, it } from 'vitest';
import { addressProblem, isPublicAddress } from '@/common/webhooks/public-address.js';

describe('addresses strangers give us to call', () => {
  it.each(['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111'])('%s is on the internet', (ip) =>
    expect(isPublicAddress(ip)).toBe(true),
  );

  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.31.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '255.255.255.255',
    '224.0.0.1',
    '::1',
    '::',
    'fe80::1',
    'fd00::1',
    '::ffff:127.0.0.1',
    '::ffff:10.0.0.1',
    '64:ff9b::a00:1',
    '2002:a00:1::',
    '2001:db8::1',
    'not an address',
  ])('%s is not', (ip) => expect(isPublicAddress(ip)).toBe(false));

  it.each([
    'https://example.com/hooks?a=1',
    'https://example.com:8443',
    'https://8.8.8.8/x',
    'https://[2606:4700:4700::1111]/',
  ])('takes %s', (url) => expect(addressProblem(url)).toBeNull());

  it.each([
    ['http://example.com', 'https'],
    ['example.com', 'https'],
    ['ftp://example.com', 'https'],
    ['https://user:pass@example.com', 'password'],
    ['https://localhost/x', 'internet'],
    ['https://127.0.0.1', 'internet'],
    ['https://2130706433', 'internet'],
    ['https://0x7f.1', 'internet'],
    ['https://[::1]:80', 'internet'],
    ['https://[::ffff:127.0.0.1]', 'internet'],
    ['https://169.254.169.254/latest/meta-data', 'internet'],
    ['https://postgres:5432', 'internet'],
  ])('refuses %s', (url, why) => expect(addressProblem(url)).toContain(why));
});
