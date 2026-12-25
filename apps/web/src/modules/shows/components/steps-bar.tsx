import { type Step, STEPS } from '@/modules/shows/helpers/event-form';

const NAMES: Readonly<Record<Step, string>> = {
  details: 'Details',
  venue: 'Venue',
  tickets: 'Tickets',
  review: 'Review',
};

/** How far along it is. Whatever is finished can be pressed. */
export const StepsBar = ({
  step,
  last,
  onStep,
}: {
  step: Step;
  last: Step;
  onStep(step: Step): void;
}) => {
  const at = STEPS.indexOf(step);
  return (
    <nav aria-label="Steps">
      <ol className="steps">
        {STEPS.map((name, index) => (
          <li key={name} data-done={index <= at || undefined}>
            <button
              type="button"
              aria-current={name === step ? 'step' : undefined}
              disabled={index > STEPS.indexOf(last)}
              onClick={() => name !== step && onStep(name)}
            >
              <span className="figures">{index + 1}</span> {NAMES[name]}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
};
