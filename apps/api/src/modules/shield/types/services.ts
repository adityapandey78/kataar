/** Cloudflare's check, with our keys for it. */
export interface TurnstileService {
  url: string;
  siteKey: string;
  secret: string;
}
