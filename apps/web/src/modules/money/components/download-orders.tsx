'use client';
import { Download } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { useAction } from '@/common/hooks/use-action';
import { downloadErrorText, downloadMessages } from '@/modules/money/helpers/money-messages';
import { downloadOrders } from '@/modules/money/services/report-api';
import type { ReportQuestion } from '@/modules/money/types/services';

export const DownloadOrders = ({ asked }: { asked: ReportQuestion }) => {
  const { busy, error, run } = useAction(downloadErrorText);
  return (
    <div className="mt-5">
      <TextButton
        busy={busy}
        onClick={() => void run(() => downloadOrders(asked), downloadMessages)}
      >
        <Download />
        {busy ? 'Making the file' : 'Download orders'}
      </TextButton>
      {error && (
        <p role="alert" className="font-medium text-alert">
          {error}
        </p>
      )}
      <p className="text-[0.9375rem] text-mute">
        Has your buyers&apos; names and email addresses. Share it with care.
      </p>
    </div>
  );
};
