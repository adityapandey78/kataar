/** A whole address of a page that anybody can open: https, with no name or password in it. */
export function isWebAddress(text: string): boolean {
  if (!/^https:\/\/\S+$/i.test(text)) return false;
  const url = URL.parse(text);
  return url !== null && url.hostname.includes('.') && !url.username && !url.password;
}
