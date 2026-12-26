import { Button } from '@/common/components/button';
import { People } from '@/common/components/icons';
import { BUTTON_TONE } from '@/common/constants/looks';
import { STEP, STEPS } from '@/modules/shows/constants/wizard-step';
import type { WizardButtonsProps } from '@/modules/shows/types/components';

export const WizardButtons = ({
  step,
  isNew,
  draftCount,
  isUploading,
  isSaving,
  isAskingToPublish,
  onStep,
  onContinue,
  onSave,
  onPublish,
}: WizardButtonsProps) => {
  const previousStep = STEPS[STEPS.indexOf(step) - 1];
  // Of several drafts it would be unclear what goes on sale, and with which changes. They go from the event's page.
  const canPublish = draftCount === 1;
  return (
    <div className="step-buttons flex-wrap">
      {previousStep && (
        <Button tone={BUTTON_TONE.QUIET} disabled={isSaving} onClick={() => onStep(previousStep)}>
          Back
        </Button>
      )}
      {step === STEP.REVIEW ? (
        <>
          <Button
            tone={draftCount > 1 ? BUTTON_TONE.PLAIN : BUTTON_TONE.QUIET}
            className="ml-auto"
            busy={isSaving && !isAskingToPublish}
            disabled={isUploading}
            onClick={onSave}
          >
            {isNew ? 'Save as draft' : 'Save changes'}
          </Button>
          {canPublish && (
            <Button className="max-sm:grow" disabled={isSaving || isUploading} onClick={onPublish}>
              <People />
              Put on sale
            </Button>
          )}
        </>
      ) : (
        <Button className="ml-auto max-sm:grow" onClick={onContinue}>
          Continue
        </Button>
      )}
    </div>
  );
};
