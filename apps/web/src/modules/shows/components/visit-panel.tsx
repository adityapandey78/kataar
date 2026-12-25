'use client';
import { useState } from 'react';
import type { EventKind, Visit } from '@kataar/shared';
import { Notice } from '@/common/components/notice';
import { Panel } from '@/common/components/panel';
import { NOTICE_TONE } from '@/common/constants/looks';
import { useAction } from '@/common/hooks/use-action';
import { ChangeButton, SaveOrCancel } from '@/modules/shows/components/in-place';
import { VisitFields } from '@/modules/shows/components/visit-fields';
import { VisitSaid } from '@/modules/shows/components/visit-said';
import { isEmpty } from '@/modules/shows/helpers/event-form';
import { visitSaved } from '@/modules/shows/helpers/says';
import {
  visitBody,
  visitErrors,
  type VisitForm,
  visitFormOf,
} from '@/modules/shows/helpers/visit-form';
import { useInPlace } from '@/modules/shows/hooks/use-in-place';

interface Props {
  /** The event's name. */
  name: string;
  event: EventKind & Visit;
  mayChange: boolean;
  /** Grows when something else on the page asks for the form. */
  asked?: number;
  onSave(visit: Partial<Visit>): Promise<unknown>;
}

/** How hard it is, what to bring, when it is open. All of it can be put right while it sells. */
export const VisitPanel = ({ name, event, mayChange, asked, onSave }: Props) => {
  // Null while nobody is changing it
  const [form, setForm] = useState<VisitForm | null>(null);
  const { busy, error, run, clearError } = useAction();
  const open = () => setForm(visitFormOf(event));
  const { form: fields, opener } = useInPlace(form !== null, { asked, open });

  if (form === null) {
    return (
      <Panel
        title="For your visitors"
        aside={
          mayChange && (
            <ChangeButton ref={opener} what="what your visitors have to know" onClick={open} />
          )
        }
      >
        <div className="border-t border-line pt-4">
          <VisitSaid event={event} />
        </div>
      </Panel>
    );
  }

  const stop = () => {
    clearError();
    setForm(null);
  };
  const wrong = visitErrors(form, event);
  return (
    <Panel title="For your visitors">
      <form
        ref={fields}
        className="grid gap-6 border-t border-line pt-4"
        onSubmit={async (submitted) => {
          submitted.preventDefault();
          if (!isEmpty(wrong)) {
            return;
          }
          if (await run(() => onSave(visitBody(form, event)), visitSaved(name))) {
            stop();
          }
        }}
      >
        <VisitFields
          event={event}
          form={form}
          errors={wrong}
          change={(part) => setForm({ ...form, ...part })}
        />
        <p className="text-mute">
          Whoever has a ticket already is not told. Write to them about anything that matters.
        </p>
        {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
        <SaveOrCancel busy={busy} disabled={!isEmpty(wrong)} onCancel={stop} />
      </form>
    </Panel>
  );
};
