import { BlockList, isIP } from 'node:net';

/** Ranges that lead into a private network, to the machine itself, or nowhere. */
const NOT_PUBLIC = new BlockList();
for (const [network, bits] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  NOT_PUBLIC.addSubnet(network, bits, 'ipv4');
}
// Within the public range of IPv6: special uses, documentation, and 6to4, which can wrap a private IPv4 address.
for (const [network, bits] of [
  ['2001::', 23],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['3fff::', 20],
] as const) {
  NOT_PUBLIC.addSubnet(network, bits, 'ipv6');
}
const PUBLIC_V6 = new BlockList();
PUBLIC_V6.addSubnet('2000::', 3, 'ipv6');

export const isPublicAddress = (ip: string): boolean => {
  switch (isIP(ip)) {
    case 4:
      return !NOT_PUBLIC.check(ip, 'ipv4');
    case 6:
      return PUBLIC_V6.check(ip, 'ipv6') && !NOT_PUBLIC.check(ip, 'ipv6');
    default:
      return false;
  }
};

const SECURE_PROTOCOL = 'https:';

/** What is wrong with an address to send to, or null. Where its name leads is checked again at every connection. */
export const addressProblem = (address: string): string | null => {
  const url = URL.parse(address);
  if (url?.protocol !== SECURE_PROTOCOL) {
    return 'Use a full address that starts with https://.';
  }
  if (url.username || url.password) {
    return 'Leave the user name and password out of the address.';
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const reachable = isIP(host) ? isPublicAddress(host) : host.includes('.');
  return reachable ? null : 'This address cannot be reached from the internet.';
};
