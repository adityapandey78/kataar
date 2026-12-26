import type { ReactNode } from 'react';
import { CopyButton } from '@/common/components/copy-button';
import { Notice } from '@/common/components/notice';
import { ActionLink } from '@/common/components/text-button';
import { LoadError } from '@/common/components/waiting';
import { NOTICE_TONE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';
import { SHOW_STATE } from '@/common/constants/show-state';
import { formatDayTime } from '@/common/helpers/format';
import { useAccount } from '@/common/hooks/use-account';
import type { Sales } from '@/common/types/services';
import { NEXT_STEP, type NextStep, SAVE_OUTCOME } from '@/modules/shows/constants/save-outcome';
import { saveOutcomeNotice } from '@/modules/shows/helpers/notices';
import { useShowStatus } from '@/modules/shows/hooks/use-show-data';
import type { ShowNoticesProps } from '@/modules/shows/types/components';
import type { SaveOutcome } from '@/modules/shows/types/helpers';

export const ShowNotices = ({ sales, error, onRetry, saveOutcome }: ShowNoticesProps) => {
  const { state, isDraft, isSelling, isStopped } = useShowStatus(sales);
  const { show } = sales;
  // The answer may have been lost on the way, and the event be on sale after all
  const isOutcomeTrue =
    saveOutcome !== null && (isDraft || saveOutcome.kind !== SAVE_OUTCOME.NOT_ON_SALE);
  return (
    <>
      {error && (
        <div className="mb-8">
          <LoadError onRetry={onRetry}>{error}</LoadError>
        </div>
      )}
      {isOutcomeTrue && (
        <div className="mb-8">
          <SaveOutcomeNotice
            outcome={saveOutcome}
            show={show}
            opensLater={state === SHOW_STATE.OPENS_LATER}
          />
        </div>
      )}
      {isStopped && isSelling && (
        <div className="mb-8">
          <Notice tone={NOTICE_TONE.CAREFUL} title="Sales stopped by Kataar">
            {show.stoppedBecause} Tickets sold stay as they are, and the money of this event is not
            paid out until this is settled. Answer our email and tell us what we should know. If
            everything is in order, sales open again on the same day.
          </Notice>
        </div>
      )}
    </>
  );
};

/** The toast reads it out. */
const SaveOutcomeNotice = ({
  outcome,
  show,
  opensLater,
}: {
  outcome: SaveOutcome;
  show: Sales['show'];
  opensLater: boolean;
}) => {
  const { salesOpenAt, venue } = show;
  const { action, ...notice } = saveOutcomeNotice(
    outcome,
    opensLater && salesOpenAt ? formatDayTime(salesOpenAt, venue.timezone) : null,
  );
  return <Notice {...notice} action={action && <NextStepButton step={action} show={show} />} />;
};

const NextStepButton = ({
  step,
  show: { id, name },
}: {
  step: NextStep;
  show: Sales['show'];
}): ReactNode => {
  const { active } = useAccount();
  switch (step) {
    case NEXT_STEP.COPY_LINK:
      return (
        <CopyButton
          value={`${window.location.origin}/${active.slug}/events/${id}`}
          label={`Copy link: ${name}`}
        >
          {step}
        </CopyButton>
      );
    case NEXT_STEP.CHANGE_DATE:
    case NEXT_STEP.CHECK_EVENT:
      return <ActionLink href={`${ROUTE.EVENTS}/${id}/edit`}>{step}</ActionLink>;
  }
};
