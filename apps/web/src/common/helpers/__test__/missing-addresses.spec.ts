import { describe, expect, it } from 'vitest';
import { missingAddresses } from '@/common/helpers/missing-addresses';

describe('the addresses the website cannot do without', () => {
  it('are named in production, so that nobody is sent to their own computer', () => {
    const env = { NODE_ENV: 'production', API_URL: 'https://api.kataar.example', GATE_URL: '' };
    expect(missingAddresses(env)).toEqual(['GATE_URL', 'WEB_URL']);
    expect(
      missingAddresses({
        ...env,
        GATE_URL: 'https://gate.kataar.example',
        WEB_URL: 'https://kataar.example',
      }),
    ).toEqual([]);
  });

  it('have a fallback on a laptop', () => {
    expect(missingAddresses({ NODE_ENV: 'development' })).toEqual([]);
  });
});
