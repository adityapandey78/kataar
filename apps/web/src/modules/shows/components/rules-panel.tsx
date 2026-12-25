'use client';
import { useState } from 'react';
import { Notice } from '@/common/components/notice';
import { Panel } from '@/common/components/panel';
import { NOTICE_TONE } from '@/common/constants/looks';
import { ageInWords } from '@/common/helpers/age';
import { languagesInWords } from '@/common/helpers/languages';
import { useAction } from '@/common/hooks/use-action';
import { ChangeButton, SaveOrCancel } from '@/modules/shows/components/in-place';
import { RulesFields } from '@/modules/shows/components/rules-fields';
import {
  isEmpty,
  type Rules,
  rulesErrors,
  type RulesForm,
  rulesOf,
} from '@/modules/shows/helpers/event-form';
import { rulesSaved } from '@/modules/shows/helpers/says';
import { useInPlace } from '@/modules/shows/hooks/use-in-place';

interface Props {
  /** The event's name. */
  name: string;
  event: Rules;
  mayChange: boolean;
  /** Grows when something else on the page asks for the form. */
  asked?: number;
  onSave(rules: RulesForm): Promise<unknown>;
}

/** Who may come, in which language, and the house rules. All three can be put right while it sells. */
export const RulesPanel = ({ name, event, mayChange, asked, onSave }: Props) => {
  // Null while nobody is changing it
  const [form, setForm] = useState<RulesForm | null>(null);
  const { busy, error, run, clearError } = useAction();
  const open = () => setForm(rulesOf(event));
  const { form: fields, opener } = useInPlace(form !== null, { asked, open });

  if (form === null) {
    return (
      <Panel
        title="Good to know"
        aside={
          mayChange && (
            <ChangeButton ref={opener} what="the age, the languages and the terms" onClick={open} />
          )
        }
      >
        <div className="border-t border-line pt-4">
          <p className="text-lg font-bold">{ageInWords(event.minAge)}</p>
          {event.minAge === null && !event.allAges && (
            <p className="text-mute">
              You have not said so. Buyers read it because no age is given.
            </p>
          )}
          <p className="text-mute">
            {event.languages.length > 0
              ? `In ${languagesInWords(event.languages)}`
              : 'No language given'}
          </p>
          {event.terms && <p className="mt-3 break-words whitespace-pre-line">{event.terms}</p>}
        </div>
      </Panel>
    );
  }

  const stop = () => {
    clearError();
    setForm(null);
  };
  const wrong = rulesErrors(form);
  return (
    <Panel title="Good to know">
      <form
        ref={fields}
        className="grid gap-4 border-t border-line pt-4"
        onSubmit={async (submitted) => {
          submitted.preventDefault();
          if (await run(() => onSave(form), rulesSaved(name))) {
            stop();
          }
        }}
      >
        <RulesFields form={form} errors={wrong} change={(part) => setForm({ ...form, ...part })} />
        <p className="text-mute">
          Whoever has a ticket already is not told. Write to them about anything that matters.
        </p>
        {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
        <SaveOrCancel busy={busy} disabled={!isEmpty(wrong)} onCancel={stop} />
      </form>
    </Panel>
  );
};
