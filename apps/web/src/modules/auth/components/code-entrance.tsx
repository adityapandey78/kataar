'use client';
import { BUTTON_NAME } from '@/common/constants/buttons';
import { LOGGED_IN } from '@/common/helpers/account-messages';
import { explainAuth } from '@/common/helpers/auth-message';
import { useAction } from '@/common/hooks/use-action';
import { CodeStep } from '@/modules/auth/components/code-step';
import { Entrance } from '@/modules/auth/components/entrance';
import { NEW_CODE_MESSAGES } from '@/modules/auth/helpers/auth-messages';
import { useResendCountdown } from '@/modules/auth/hooks/use-resend-countdown';
import { sendCode, signInWithCode } from '@/modules/auth/services/auth-api';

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
  const [resendIn, startResendCountdown] = useResendCountdown(true);

  const submitCode = (code: string) =>
    void run(() => signInWithCode(email, code), LOGGED_IN, { navigate: onSignedIn });
  const resendCode = async () => {
    const isSent = await run(() => sendCode(email), NEW_CODE_MESSAGES, {
      buttonName: BUTTON_NAME.RESEND,
    });
    if (isSent) {
      startResendCountdown();
    }
  };

  return (
    <Entrance title="Check your email" progress={0.6} error={error}>
      <CodeStep
        email={email}
        busy={busy}
        pressed={pressed}
        resendIn={resendIn}
        onSubmitCode={submitCode}
        onResendCode={() => void resendCode()}
        onChangeEmail={onChangeEmail}
      />
    </Entrance>
  );
};
