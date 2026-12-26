'use client';
import { useState } from 'react';
import { GREETING_DAYS } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Select } from '@/common/components/controls';
import { NothingYet, Panel } from '@/common/components/panel';
import { SecretOnce } from '@/common/components/secret-once';
import { BUTTON_SIZE } from '@/common/constants/looks';
import { formatWhen } from '@/common/helpers/when';
import { useAction } from '@/common/hooks/use-action';
import { Greeting } from '@/modules/shows/components/greeting';
import { greetingLinkMade } from '@/modules/shows/helpers/video-messages';
import type { GreetingsPanelProps } from '@/modules/shows/types/components';

/** Buyers see one only after somebody here said so. */
export const GreetingsPanel = ({
  greetings,
  performers,
  inSeries,
  mayAsk,
  mayChange,
  preferences,
  onAsk,
  onChange,
  onRemove,
}: GreetingsPanelProps) => (
  <Panel title="Greetings from performers">
    {greetings.length === 0 && (
      <NothingYet title="No greetings yet">
        {performers.length === 0
          ? 'Name who is on stage first. Then you can send each of them a link for a short video to your guests.'
          : 'Send a performer a link. They film up to a minute with their phone, without an account, and you decide whether buyers see it.'}
      </NothingYet>
    )}
    <ul className="divide-y divide-line border-y border-line empty:hidden">
      {greetings.map((greeting) => (
        <li key={greeting.id} className="py-4">
          <Greeting
            greeting={greeting}
            inSeries={inSeries}
            mayChange={mayChange}
            preferences={preferences}
            onChange={(change) => onChange(greeting.id, change)}
            onRemove={() => onRemove(greeting.id)}
          />
        </li>
      ))}
    </ul>
    {mayAsk && performers.length > 0 && (
      <AskForGreeting performers={performers} onAsk={onAsk} preferences={preferences} />
    )}
  </Panel>
);

const AskForGreeting = ({
  performers,
  onAsk,
  preferences,
}: Pick<GreetingsPanelProps, 'performers' | 'onAsk' | 'preferences'>) => {
  const [chosenId, setChosenId] = useState('');
  const [newLink, setNewLink] = useState<Awaited<ReturnType<typeof onAsk>> | null>(null);
  const { busy, error, run } = useAction();
  // The list may have changed since
  const onlyPerformer = performers.length === 1 ? performers[0] : undefined;
  const performer = performers.find(({ id }) => id === chosenId) ?? onlyPerformer;

  const makeLink = async () => {
    if (!performer) {
      return;
    }
    await run(async () => {
      setNewLink(await onAsk(performer.id));
      setChosenId('');
    }, greetingLinkMade(performer.name));
  };
  if (newLink) {
    return (
      <div className="mt-6">
        <SecretOnce
          secret={newLink.link}
          name={`Link for ${newLink.performer}`}
          onSaved={() => setNewLink(null)}
        >
          {`Send this link to ${newLink.performer}. It takes one video, until ${formatWhen(newLink.linkExpiresAt!, preferences)}. We show it only now.`}
        </SecretOnce>
      </div>
    );
  }
  return (
    <form
      className="mt-6 grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void makeLink();
      }}
    >
      <Select
        label="Who should send a greeting?"
        value={performer?.id ?? ''}
        options={performers.map(({ id, name, role }) => ({
          value: id,
          label: name,
          note: role ?? undefined,
        }))}
        placeholder="Choose a performer"
        hint={`The link is good for one video and ${GREETING_DAYS} days.`}
        error={error}
        onChange={setChosenId}
      />
      <div>
        <Button type="submit" size={BUTTON_SIZE.SMALL} busy={busy} disabled={!performer}>
          Make a link
        </Button>
      </div>
    </form>
  );
};
