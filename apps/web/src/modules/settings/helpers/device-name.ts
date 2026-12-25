// Order matters: Edge and Chrome also call themselves Safari, and Edge calls itself Chrome.
const BROWSERS: [RegExp, string][] = [
  [/\bEdg/, 'Edge'],
  [/\bOPR\//, 'Opera'],
  [/\bFirefox\/|\bFxiOS\//, 'Firefox'],
  [/\bChrome\/|\bCriOS\//, 'Chrome'],
  [/\bSafari\//, 'Safari'],
];
const SYSTEMS: [RegExp, string][] = [
  [/iPhone/, 'an iPhone'],
  [/iPad/, 'an iPad'],
  [/Android/, 'Android'],
  [/Macintosh/, 'a Mac'],
  [/Windows/, 'Windows'],
  [/Linux/, 'Linux'],
];

/** Enough of a browser's own description for someone to recognise their device. */
export const deviceName = (userAgent: string | null | undefined): string => {
  const nameIn = (names: [RegExp, string][]) =>
    names.find(([pattern]) => pattern.test(userAgent ?? ''))?.[1];
  const browser = nameIn(BROWSERS);
  const system = nameIn(SYSTEMS);
  return browser && system ? `${browser} on ${system}` : 'Unknown device';
};
