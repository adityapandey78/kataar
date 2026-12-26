import { describe, expect, it } from 'vitest';
import { ApiError } from '@/common/services/api';
import { explainReportFailure } from '@/modules/event/helpers/report';

describe('a report that was not sent', () => {
  it('says that another one does no harm when no answer came', () => {
    expect(explainReportFailure(new TypeError('Failed to fetch'))).toMatch(
      /two are better than none/,
    );
  });

  it('says how long to wait after too many', () => {
    expect(
      explainReportFailure(
        new ApiError(429, 'rate_limited', 'Try again in an hour, or write to help@kataar.test.'),
      ),
    ).toMatch(/help@kataar\.test/);
  });

  it('says that nothing typed is lost', () => {
    expect(explainReportFailure(new ApiError(500, 'internal', 'Internal server error'))).toMatch(
      /still here/,
    );
  });
});
