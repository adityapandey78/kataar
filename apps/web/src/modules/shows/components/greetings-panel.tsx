'use client';
import { useState } from 'react';
import {
  GREETING_DAYS,
  GREETING_STATE,
  type Json,
  MAX_VIDEO_WORDS,
  type Preferences,
  type ShownVideo,
} from '@kataar/shared';
import { Button } from '@/common/components/button';
import { Select } from '@/common/components/controls';
import { TextArea } from '@/common/components/field';
import { Notice } from '@/common/components/notice';
import { NothingYet, Panel } from '@/common/components/panel';
import { SecretOnce } from '@/common/components/secret-once';
import { Switch } from '@/common/components/switch';
import { ConfirmButton, TextButton } from '@/common/components/text-button';
import { VideoPlayer } from '@/common/components/video-player';
import { BUTTON_NAME } from '@/common/constants/buttons';
import { BUTTON_SIZE, NOTICE_TONE } from '@/common/constants/looks';
import { formatWhen } from '@/common/helpers/when';
import { useAction } from '@/common/hooks/use-action';
import type { Sales } from '@/common/services/sales';
import {
  greetingDeleted,
  greetingSaved,
  linkMade,
  linkTakenBack,
} from '@/modules/shows/helpers/video-says';
import type { askGreeting, changeGreeting, GreetingRow } from '@/modules/shows/services/videos-api';

type Change = Parameters<typeof changeGreeting>[1];
interface Props {
  greetings: GreetingRow[];
  /** Of the event. Only they can be asked. */
  performers: Sales['performers'];
  inSeries: boolean;
  /** Not once the event is over. */
  mayAsk: boolean;
  /** Not once it is cancelled. Taking one away stays possible. */
  mayChange: boolean;
  preferences: Preferences;
  onAsk(performerId: string): ReturnType<typeof askGreeting>;
  onChange(id: string, change: Change): Promise<unknown>;
  onRemove(id: string): Promise<unknown>;
}

/** What performers send without an account. Buyers see one only after somebody here said so. */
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
}: Props) => {
  return (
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
              {...{ greeting, inSeries, mayChange, preferences }}
              onChange={(change) => onChange(greeting.id, change)}
              onRemove={() => onRemove(greeting.id)}
            />
          </li>
        ))}
      </ul>
      {mayAsk && performers.length > 0 && <Ask {...{ performers, onAsk, preferences }} />}
    </Panel>
  );
};

const Ask = ({
  performers,
  onAsk,
  preferences,
}: Pick<Props, 'performers' | 'onAsk' | 'preferences'>) => {
  const [chosen, setChosen] = useState('');
  const [made, setMade] = useState<Awaited<ReturnType<Props['onAsk']>> | null>(null);
  const { busy, error, run } = useAction();
  if (made) {
    return (
      <div className="mt-6">
        <SecretOnce
          secret={made.link}
          name={`Link for ${made.performer}`}
          onSaved={() => setMade(null)}
        >
          {`Send this link to ${made.performer}. It takes one video, until ${formatWhen(made.linkExpiresAt!, preferences)}. We show it only now.`}
        </SecretOnce>
      </div>
    );
  }
  // The list may have changed since
  const performer =
    performers.find(({ id }) => id === chosen) ??
    (performers.length === 1 ? performers[0] : undefined);
  return (
    <form
      className="mt-6 grid gap-3"
      onSubmit={async (submitted) => {
        submitted.preventDefault();
        if (!performer) {
          return;
        }
        await run(
          () =>
            onAsk(performer.id).then((link) => {
              setMade(link);
              setChosen('');
            }),
          linkMade(performer.name),
        );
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
        onChange={setChosen}
      />
      <div>
        <Button type="submit" size={BUTTON_SIZE.SMALL} busy={busy} disabled={!performer}>
          Make a link
        </Button>
      </div>
    </form>
  );
};

interface GreetingProps extends Pick<Props, 'inSeries' | 'mayChange' | 'preferences'> {
  greeting: GreetingRow;
  onChange(change: Change): Promise<unknown>;
  onRemove(): Promise<unknown>;
}

const Greeting = ({
  greeting,
  inSeries,
  mayChange,
  preferences,
  onChange,
  onRemove,
}: GreetingProps) => {
  const { performer, state, linkExpiresAt, video } = greeting;
  if (video) {
    return <Arrived {...{ greeting, video, inSeries, mayChange, onChange, onRemove }} />;
  }
  if (state === GREETING_STATE.REFUSED) {
    return <Refused performer={performer} onRemove={onRemove} />;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
      <div className="min-w-0 grow basis-48">
        <h3 className="text-[1.0625rem] font-bold break-words">{performer}</h3>
        <p className="text-mute">
          {state === GREETING_STATE.PREPARING || !linkExpiresAt
            ? 'Has sent a video. We are preparing it.'
            : `Has a link, good until ${formatWhen(linkExpiresAt, preferences)}`}
        </p>
      </div>
      <ConfirmButton
        label={`Take back the link for ${performer}`}
        title={`Take back the link for ${performer}?`}
        body="It stops working at once, also for a video that is on its way."
        danger
        says={linkTakenBack(performer)}
        onConfirm={onRemove}
      >
        Take back
      </ConfirmButton>
    </div>
  );
};

/** Nothing came of it, and its link is used up. */
const Refused = ({
  performer,
  onRemove,
}: { performer: string } & Pick<GreetingProps, 'onRemove'>) => (
  <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
    <div className="min-w-0 grow basis-48">
      <h3 className="text-[1.0625rem] font-bold break-words">{performer}</h3>
      <p className="text-mute">
        Sent a video that takes too long to prepare, and the link is used up. Make a new one, and
        ask for the video in 1080p.
      </p>
    </div>
    <ConfirmButton
      label={`Clear away the greeting from ${performer}`}
      title={`Clear away the greeting from ${performer}?`}
      body="Nothing is lost: there is no video that anybody could use."
      says={greetingDeleted(performer)}
      onConfirm={onRemove}
    >
      Clear away
    </ConfirmButton>
  </div>
);

const Arrived = ({
  greeting,
  video,
  inSeries,
  mayChange,
  onChange,
  onRemove,
}: Omit<GreetingProps, 'preferences'> & { video: Json<ShownVideo> }) => {
  const { performer, state } = greeting;
  const shown = state === GREETING_STATE.SHOWN;
  const [words, setWords] = useState(video.words ?? '');
  const [onAllDates, setOnAllDates] = useState(greeting.onAllDates);
  const { busy, error, run, pressed } = useAction();
  const save = (show: boolean) =>
    void run(
      () => onChange({ shown: show, onAllDates, words: words.trim() || null }),
      greetingSaved(performer, show),
      { button: show ? undefined : 'hide' },
    );
  const isAsItWas = (words.trim() || null) === video.words && onAllDates === greeting.onAllDates;
  return (
    <div className="grid gap-4">
      <div>
        <h3 className="text-[1.0625rem] font-bold break-words">{performer} sent a greeting</h3>
        <p className="text-mute">
          {shown ? 'Buyers see it on the page of this event.' : 'Only you see it so far.'}
        </p>
      </div>
      <VideoPlayer
        video={video}
        words={mayChange ? null : video.words}
        name={`the greeting from ${performer}`}
      />
      {mayChange && (
        <TextArea
          label="What is said in it, optional"
          rows={2}
          maxLength={MAX_VIDEO_WORDS}
          value={words}
          hint="Plain text, under the video, for people who cannot hear it."
          onChange={(event) => setWords(event.target.value)}
        />
      )}
      {mayChange && inSeries && (
        <Switch on={onAllDates} onChange={setOnAllDates}>
          On every date that names {performer}
        </Switch>
      )}
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        {mayChange && (
          <Button
            size={BUTTON_SIZE.SMALL}
            busy={busy && pressed === undefined}
            disabled={busy || (shown && isAsItWas)}
            aria-label={`${shown ? 'Save' : 'Show it'}: the greeting from ${performer}`}
            onClick={() => save(true)}
          >
            {shown ? 'Save' : 'Show it'}
          </Button>
        )}
        {mayChange && shown && (
          <TextButton
            busy={busy && pressed === BUTTON_NAME.HIDE}
            disabled={busy}
            aria-label={`Stop showing it: the greeting from ${performer}`}
            onClick={() => save(false)}
          >
            Stop showing it
          </TextButton>
        )}
        <ConfirmButton
          label={`Do not use it: the greeting from ${performer}`}
          title={`Delete the greeting from ${performer}?`}
          body="The video is gone for good. For another one, make a new link."
          confirmLabel="Delete it"
          danger
          disabled={busy}
          says={greetingDeleted(performer)}
          onConfirm={onRemove}
        >
          Do not use it
        </ConfirmButton>
      </div>
    </div>
  );
};
