'use client';
import { BUTTON_NAME } from '@/common/constants/buttons';
import { LOGGED_IN } from '@/common/helpers/account-says';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import { CodeStep } from '@/modules/auth/components/code-step';
import { Entrance } from '@/modules/auth/components/entrance';
import { NEW_CODE_SENT } from '@/modules/auth/helpers/says';
import { useResendCountdown } from '@/modules/auth/hooks/use-resend-countdown';
import { sendCode, signInWithCode } from '@/modules/auth/services/auth-api';

/** The page after a code was mailed. `onSignedIn` runs once the right one is typed. */
export const CodeEntrance = ({
  email,
  onSignedIn,
  onChangeEmail,
}: {
  email: string;
  onSignedIn(): unknown;
  onChangeEmail(): void;
}) => {
  const { busy, pressed, error, run } = useAction(explainAuth);
  const [resendIn, startResend] = useResendCountdown(true);
  return (
    <Entrance title="Check your email" progress={0.6} error={error}>
      <CodeStep
        email={email}
        busy={busy}
        pressed={pressed}
        resendIn={resendIn}
        onCode={(code) =>
          void run(() => signInWithCode(email, code).then(() => email), LOGGED_IN, {
            leave: onSignedIn,
          })
        }
        onResend={() =>
          void run(() => sendCode(email), NEW_CODE_SENT, { button: BUTTON_NAME.RESEND }).then(
            (sent) => sent && startResend(),
          )
        }
        onChangeEmail={onChangeEmail}
      />
    </Entrance>
  );
};
