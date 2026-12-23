'use client';
import { useState } from 'react';
import { Button } from '@/common/components/button';
import { Edit } from '@/common/components/icons';
import { NothingYet, Panel } from '@/common/components/panel';
import { TextButton } from '@/common/components/text-button';
import { useAction } from '@/common/hooks/use-action';
import { AboutField } from '@/modules/shows/components/about-field';
import { aboutProblem } from '@/modules/shows/helpers/event-form';
import { descriptionSaved } from '@/modules/shows/helpers/says';
import { useInPlace } from '@/modules/shows/hooks/use-in-place';

interface Props {
  /** The event's name. */
  name: string;
  text: string | null;
  mayChange: boolean;
  onSave(words: string): Promise<unknown>;
}

/** What buyers read about an event, which can be put better at any time. */
export function AboutPanel({ name, text, mayChange, onSave }: Props) {
  // Null while nobody is writing
  const [words, setWords] = useState<string | null>(null);
  const { busy, error, run, clearError } = useAction();
  const writing = words !== null;
  const { form, opener } = useInPlace(writing);

  if (!writing) {
    return (
      <Panel
        title="About"
        aside={
          mayChange && (
            <TextButton ref={opener} aria-label="Change what buyers read about this event" onClick={() => setWords(text ?? '')}>
              <Edit />
              Change
            </TextButton>
          )
        }
      >
        {text ? <p className="border-t border-line pt-4 break-words whitespace-pre-line">{text}</p> : <NothingYet title="No description yet">{mayChange && 'A few lines help people decide.'}</NothingYet>}
      </Panel>
    );
  }

  const stop = () => {
    clearError();
    setWords(null);
  };
  const tooLong = aboutProblem(words);
  return (
    <Panel title="About">
      <form
        ref={form}
        className="grid gap-4 border-t border-line pt-4"
        onSubmit={async (event) => {
          event.preventDefault();
          if (await run(() => onSave(words), descriptionSaved(name))) stop();
        }}
      >
        <AboutField value={words} error={tooLong ?? error} onChange={setWords} />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <Button type="submit" size="small" busy={busy} disabled={tooLong !== null}>
            Save
          </Button>
          <TextButton disabled={busy} onClick={stop}>
            Cancel
          </TextButton>
        </div>
      </form>
    </Panel>
  );
}
