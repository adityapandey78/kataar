'use client';
import { useState } from 'react';
import type { EventCategory, EventType } from '@kataar/shared';
import { Notice } from '@/common/components/notice';
import { Panel } from '@/common/components/panel';
import { NOTICE_TONE } from '@/common/constants/looks';
import { labelOf } from '@/common/helpers/event-label';
import { useAction } from '@/common/hooks/use-action';
import { ChangeButton, SaveOrCancel } from '@/modules/shows/components/in-place';
import { TypeFields } from '@/modules/shows/components/type-fields';
import {
  isEmpty,
  kindOf,
  type KindBody,
  typeErrors,
  type TypeForm,
  typeOf,
} from '@/modules/shows/helpers/event-form';
import { typeSaved } from '@/modules/shows/helpers/says';
import { useInPlace } from '@/modules/shows/hooks/use-in-place';

interface Props {
  /** The event's name. */
  name: string;
  event: { type: EventType | null; category: EventCategory; suggestedType: string | null };
  mayChange: boolean;
  /** Grows when something else on the page asks for the form. */
  asked?: number;
  onSave(kind: KindBody): Promise<unknown>;
}

/** What an event is, and so where buyers find it (`ExplorePanel`). No ticket depends on it, so it can be changed at any time. */
export const TypePanel = ({ name, event, mayChange, asked, onSave }: Props) => {
  // Null while nobody is changing it
  const [form, setForm] = useState<TypeForm | null>(null);
  const { busy, error, run, clearError } = useAction();
  const open = () => setForm(typeOf(event));
  const { form: fields, opener } = useInPlace(form !== null, { asked, open });

  if (form === null) {
    return (
      <Panel
        title="What it is"
        aside={mayChange && <ChangeButton ref={opener} what="what this event is" onClick={open} />}
      >
        <div className="border-t border-line pt-4">
          <p className="text-lg font-bold">{event.suggestedType ?? labelOf(event)}</p>
        </div>
      </Panel>
    );
  }

  const stop = () => {
    clearError();
    setForm(null);
  };
  const missing = typeErrors(form);
  return (
    <Panel title="What it is">
      <form
        ref={fields}
        className="grid gap-4 border-t border-line pt-4"
        onSubmit={async (submitted) => {
          submitted.preventDefault();
          if (!isEmpty(missing)) {
            return;
          }
          if (await run(() => onSave(kindOf(form)), typeSaved(name))) {
            stop();
          }
        }}
      >
        <TypeFields
          form={form}
          errors={{}}
          change={(part) => setForm({ ...form, ...part })}
          leaveField={() => {}}
        />
        <p className="text-mute">Tickets and prices stay as they are.</p>
        {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
        <SaveOrCancel busy={busy} disabled={!isEmpty(missing)} onCancel={stop} />
      </form>
    </Panel>
  );
};
