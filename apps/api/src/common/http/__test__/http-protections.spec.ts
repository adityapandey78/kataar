import { describe, expect, it } from 'vitest';
import { securityHeaders } from '@/common/http/http-protections.js';

describe('securityHeaders', () => {
  it('locks down how browsers may use API responses', () => {
    expect(securityHeaders('development')).toEqual({
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
      'cross-origin-resource-policy': 'same-site',
      'referrer-policy': 'no-referrer',
      'x-content-type-options': 'nosniff',
      'x-frame-options': 'DENY',
    });
  });

  it('adds HSTS only in production, where the API is served over HTTPS', () => {
    expect(securityHeaders('production')).toMatchObject({
      'strict-transport-security': 'max-age=31536000; includeSubDomains',
    });
    expect(securityHeaders('test')).not.toHaveProperty('strict-transport-security');
  });
});
