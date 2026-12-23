'use client';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import { CodeStep } from '@/modules/auth/components/code-step';
import { Entrance } from '@/modules/auth/components/entrance';
import { useResendCountdown } from '@/modules/auth/hooks/use-resend-countdown';
import { sendCode, signInWithCode } from '@/modules/auth/services/auth-api';

/** The page after a code was mailed. `onSignedIn` runs once the right one is typed. */
export function CodeEntrance({ email, onSignedIn, onChangeEmail }: { email: string; onSignedIn(): Promise<unknown> | void; onChangeEmail(): void }) {
  const { busy, error, run } = useAction(explainAuth);
  const [resendIn, startResend] = useResendCountdown(true);
  return (
    <Entrance title="Check your email" progress={0.6} error={error}>
      <CodeStep
        email={email}
        busy={busy}
        resendIn={resendIn}
        onCode={(code) =>
          void run(async () => {
            await signInWithCode(email, code);
            await onSignedIn();
          })
        }
        onResend={() => void run(() => sendCode(email)).then((sent) => sent && startResend())}
        onChangeEmail={onChangeEmail}
      />
    </Entrance>
  );
}
