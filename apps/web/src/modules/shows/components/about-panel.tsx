'use client';
import { useState } from 'react';
import { NothingYet, Panel } from '@/common/components/panel';
import { useAction } from '@/common/hooks/use-action';
import { AboutField } from '@/modules/shows/components/about-field';
import { ChangeButton, SaveOrCancel } from '@/modules/shows/components/in-place';
import { aboutProblem } from '@/modules/shows/helpers/event-form';
import { descriptionSaved } from '@/modules/shows/helpers/says';
import { useInPlace } from '@/modules/shows/hooks/use-in-place';

interface Props {
  /** The event's name. */
  name: string;
  text: string | null;
  mayChange: boolean;
  /** Grows when something else on the page asks for the form. */
  asked?: number;
  onSave(words: string): Promise<unknown>;
}

/** What buyers read about an event, which can be put better at any time. */
export const AboutPanel = ({ name, text, mayChange, asked, onSave }: Props) => {
  // Null while nobody is writing
  const [words, setWords] = useState<string | null>(null);
  const { busy, error, run, clearError } = useAction();
  const writing = words !== null;
  const open = () => setWords(text ?? '');
  const { form, opener } = useInPlace(writing, { asked, open });

  if (!writing) {
    return (
      <Panel
        title="About"
        aside={
          mayChange && (
            <ChangeButton ref={opener} what="what buyers read about this event" onClick={open} />
          )
        }
      >
        {text ? (
          <p className="border-t border-line pt-4 break-words whitespace-pre-line">{text}</p>
        ) : (
          <NothingYet title="No description yet">
            {mayChange && 'A few lines help people decide.'}
          </NothingYet>
        )}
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
          if (await run(() => onSave(words), descriptionSaved(name))) {
            stop();
          }
        }}
      >
        <AboutField value={words} error={tooLong ?? error} onChange={setWords} />
        <SaveOrCancel busy={busy} disabled={tooLong !== null} onCancel={stop} />
      </form>
    </Panel>
  );
};
