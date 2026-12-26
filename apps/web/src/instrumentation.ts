import { IS_DEMO } from '@/common/constants/demo';
import { logFailure } from '@/common/helpers/log-failure';
import { missingAddresses } from '@/common/helpers/missing-addresses';

/** Next calls it once, when the server starts and before it answers anybody. */
export const register = (): void => {
  // The demo is its own API and gate
  const missing = IS_DEMO ? [] : missingAddresses(process.env);
  if (missing.length > 0) {
    // After an error thrown here Next goes on, and answers everybody with 500
    logFailure(`Invalid environment: ${missing.join(', ')} needed in production`);
    process.exit(1);
  }
};
