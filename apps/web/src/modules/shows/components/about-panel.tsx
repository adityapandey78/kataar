'use client';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/common/components/button';
import { Panel } from '@/common/components/panel';
import { TextButton } from '@/common/components/text-button';
import { useAction } from '@/common/hooks/use-action';
import { AboutField } from '@/modules/shows/components/about-field';
import { aboutProblem } from '@/modules/shows/helpers/event-form';

interface Props {
  text: string | null;
  mayChange: boolean;
  onSave(words: string): Promise<unknown>;
}

/** What buyers read about an event, which can be put better at any time. */
export function AboutPanel({ text, mayChange, onSave }: Props) {
  // Null while nobody is writing
  const [words, setWords] = useState<string | null>(null);
  const { busy, error, run, clearError } = useAction();
  const writing = words !== null;
  const field = useRef<HTMLTextAreaElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const wasWriting = useRef(false);
  // The keyboard follows: into the field, and back to where it came from
  useEffect(() => {
    if (writing) field.current?.focus();
    else if (wasWriting.current) opener.current?.focus();
    wasWriting.current = writing;
  }, [writing]);

  if (!writing) {
    return (
      <Panel
        title="About"
        aside={
          mayChange && (
            <TextButton ref={opener} aria-label="Change what buyers read about this event" onClick={() => setWords(text ?? '')}>
              Change
            </TextButton>
          )
        }
      >
        <p className={`border-t border-line pt-4 break-words whitespace-pre-line ${text ? '' : 'text-mute'}`}>{text ?? 'Buyers read nothing about this event yet.'}</p>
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
        className="grid gap-4 border-t border-line pt-4"
        onSubmit={async (event) => {
          event.preventDefault();
          if (await run(() => onSave(words))) stop();
        }}
      >
        <AboutField ref={field} value={words} error={tooLong ?? error} onChange={setWords} />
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
