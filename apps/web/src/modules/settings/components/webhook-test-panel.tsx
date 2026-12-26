'use client';
import { Button } from '@/common/components/button';
import { Notice } from '@/common/components/notice';
import { Panel } from '@/common/components/panel';
import { BUTTON_SIZE, BUTTON_TONE, NOTICE_TONE } from '@/common/constants/looks';
import { useAction } from '@/common/hooks/use-action';
import { testSent } from '@/modules/settings/helpers/settings-messages';

export const WebhookTestPanel = ({
  host,
  isEnabled,
  isFirstStep,
  onSendTest,
}: {
  host: string;
  isEnabled: boolean;
  isFirstStep: boolean;
  onSendTest(): Promise<void>;
}) => {
  const { busy, error, run } = useAction();
  return (
    <Panel title="Try it">
      <p className="mb-4 text-mute">Sends a made-up booking, marked as a test.</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button
          size={BUTTON_SIZE.SMALL}
          tone={isFirstStep ? BUTTON_TONE.PLAIN : BUTTON_TONE.QUIET}
          disabled={!isEnabled}
          busy={busy}
          onClick={() => void run(onSendTest, testSent(host))}
        >
          Send a test
        </Button>
        {!isEnabled && <span className="text-mute">Turn it on first.</span>}
      </div>
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
    </Panel>
  );
};
