/** A whole address of a page that anybody can open: https, with no name or password in it. */
export const isWebAddress = (text: string): boolean => {
  if (!/^https:\/\/\S+$/i.test(text)) {
    return false;
  }
  // Not `URL.parse`, which Safari has only since version 18
  const url = URL.canParse(text) ? new URL(text) : null;
  return url !== null && url.hostname.includes('.') && !url.username && !url.password;
};
