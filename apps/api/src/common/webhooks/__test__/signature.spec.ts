import { describe, expect, it } from 'vitest';
import { signedHeaders, signingSecret } from '@/common/webhooks/signature.js';

describe('webhook signatures', () => {
  it('signs like the example of standardwebhooks.com', () => {
    // prettier-ignore
    const headers = signedHeaders('whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw', 'msg_p5jXN8AQM9LWM0D4loKWxJek', '{"test": 2432232314}', new Date(1_614_265_330_000));
    expect(headers).toEqual({
      'webhook-id': 'msg_p5jXN8AQM9LWM0D4loKWxJek',
      'webhook-timestamp': '1614265330',
      'webhook-signature': 'v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=',
    });
  });

  it('gives each address its own secret, the same every time', () => {
    const key = 'A'.repeat(43);
    expect(signingSecret(key, 'a')).toMatch(/^whsec_[A-Za-z0-9+/]{43}=$/);
    expect(signingSecret(key, 'a')).toBe(signingSecret(key, 'a'));
    expect(signingSecret(key, 'a')).not.toBe(signingSecret(key, 'b'));
    expect(signingSecret(key, 'a')).not.toBe(signingSecret('B'.repeat(43), 'a'));
  });
});
