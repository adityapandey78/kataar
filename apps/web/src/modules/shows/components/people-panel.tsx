'use client';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import type { EventPeople, Json } from '@kataar/shared';
import { Notice } from '@/common/components/notice';
import { NothingYet, Panel } from '@/common/components/panel';
import { NOTICE_TONE } from '@/common/constants/looks';
import { useAction } from '@/common/hooks/use-action';
import { ChangeButton, SaveOrCancel } from '@/modules/shows/components/in-place';
import { PeopleFields } from '@/modules/shows/components/people-fields';
import { PeopleLines } from '@/modules/shows/components/people-lines';
import { isEmpty } from '@/modules/shows/helpers/event-form';
import {
  type PeopleForm,
  peopleErrors,
  peopleFrom,
  withPicture,
} from '@/modules/shows/helpers/people-form';
import { peopleSaved } from '@/modules/shows/helpers/says';
import { useInPlace } from '@/modules/shows/hooks/use-in-place';
import { usePictureUploads } from '@/modules/shows/hooks/use-picture-upload';

interface Props {
  /** The event's name. */
  name: string;
  event: Json<EventPeople>;
  mayChange: boolean;
  /** `seen`: the lists as they were when somebody began to change them. The page asks again meanwhile. */
  onSave(people: PeopleForm, seen: Json<EventPeople>): Promise<unknown>;
}

/** Who is on stage and who pays for it. A bill changes until the evening itself, so this can be changed at any time. */
export const PeoplePanel = ({ name, event, mayChange, onSave }: Props) => {
  // Null while nobody is changing it
  const [form, setForm] = useState<PeopleForm | null>(null);
  const [seen, setSeen] = useState(event);
  const change = (next: (now: PeopleForm) => PeopleForm) => setForm((now) => now && next(now));
  const pictures = usePictureUploads((key, picture) =>
    change((now) => withPicture(now, key, picture)),
  );
  const { busy, error, run, clearError } = useAction();
  /** Nothing is called wrong before somebody wanted to save it. */
  const [tried, setTried] = useState(false);
  const { form: fields, opener } = useInPlace(form !== null);
  const start = () => {
    setSeen(event);
    setForm(peopleFrom(event));
  };

  if (form === null) {
    const { performers, sponsors } = event;
    return (
      <Panel
        title="On stage"
        aside={
          mayChange && (
            <ChangeButton ref={opener} what="who is on stage and who supports it" onClick={start} />
          )
        }
      >
        {performers.length + sponsors.length > 0 ? (
          <div className="border-t border-line pt-4">
            <PeopleLines {...event} />
          </div>
        ) : (
          <NothingYet title="Nobody named yet">
            {mayChange && 'People search for names. With them they find this event.'}
          </NothingYet>
        )}
      </Panel>
    );
  }

  const stop = () => {
    for (const { key } of [...form.performers, ...form.sponsors]) {
      pictures.of(key).stop();
    }
    clearError();
    setTried(false);
    setForm(null);
  };
  const wrong = peopleErrors(form);
  return (
    <Panel title="On stage">
      <form
        ref={fields}
        className="grid gap-6 border-t border-line pt-4"
        onSubmit={async (submitted) => {
          submitted.preventDefault();
          flushSync(() => setTried(true));
          // The list may be longer than the screen
          if (!isEmpty(wrong)) {
            return submitted.currentTarget
              .querySelector<HTMLElement>('[aria-invalid="true"]')
              ?.focus();
          }
          if (await run(() => onSave(form, seen), peopleSaved(name))) {
            stop();
          }
        }}
      >
        <PeopleFields
          people={form}
          pictures={pictures}
          errors={tried ? wrong : {}}
          onChange={change}
        />
        <p className="text-mute">
          Whoever has a ticket already is not told. Write to them about anything that matters.
        </p>
        {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
        <SaveOrCancel
          busy={busy}
          disabled={pictures.onTheWay || (tried && !isEmpty(wrong))}
          onCancel={stop}
        />
      </form>
    </Panel>
  );
};
