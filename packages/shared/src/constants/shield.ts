/** The request header a solved browser check travels in. */
export const CHECK_HEADER = 'x-kataar-check';

/** Why a buyer's request was stopped for the check. The storefront repeats it once with a solved one. */
export const CHECK_REQUIRED = 'shield.check_required';

/** What `shield.check_required` brings: how the browser gets the check. */
export interface CheckNeeded {
  siteKey: string;
  script: string;
}
