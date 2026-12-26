import { STEP, type Step, STEPS } from '@/modules/shows/constants/wizard-step';

const STEP_NAMES: Readonly<Record<Step, string>> = {
  [STEP.DETAILS]: 'Details',
  [STEP.VENUE]: 'Venue',
  [STEP.TICKETS]: 'Tickets',
  [STEP.REVIEW]: 'Review',
};

export const StepsBar = ({
  step,
  lastStep,
  onStep,
}: {
  step: Step;
  lastStep: Step;
  onStep(step: Step): void;
}) => {
  const stepIndex = STEPS.indexOf(step);
  return (
    <nav aria-label="Steps">
      <ol className="steps">
        {STEPS.map((name, index) => (
          <li key={name} data-done={index <= stepIndex || undefined}>
            <button
              type="button"
              aria-current={name === step ? 'step' : undefined}
              disabled={index > STEPS.indexOf(lastStep)}
              onClick={() => name !== step && onStep(name)}
            >
              <span className="figures">{index + 1}</span> {STEP_NAMES[name]}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
};
