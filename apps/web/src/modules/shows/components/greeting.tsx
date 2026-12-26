'use client';
import { type ReactNode, useState } from 'react';
import { GREETING_STATE, type Json, MAX_VIDEO_WORDS, type ShownVideo } from '@kataar/shared';
import { Button } from '@/common/components/button';
import { TextArea } from '@/common/components/field';
import { Notice } from '@/common/components/notice';
import { Switch } from '@/common/components/switch';
import { ConfirmButton, TextButton } from '@/common/components/text-button';
import { VideoPlayer } from '@/common/components/video-player';
import { BUTTON_NAME } from '@/common/constants/buttons';
import { BUTTON_SIZE, NOTICE_TONE } from '@/common/constants/looks';
import { formatWhen } from '@/common/helpers/when';
import { useAction } from '@/common/hooks/use-action';
import {
  greetingDeleted,
  greetingLinkRemoved,
  greetingSaved,
} from '@/modules/shows/helpers/video-messages';
import type { GreetingProps } from '@/modules/shows/types/components';

export const Greeting = (props: GreetingProps) => {
  const {
    greeting: { performer, state, linkExpiresAt, video },
    preferences,
    onRemove,
  } = props;
  if (video) {
    return <ArrivedGreeting {...props} video={video} />;
  }
  if (state === GREETING_STATE.REFUSED) {
    return (
      // Its own key, so that a question about the link does not stay open and become another one
      <GreetingWithoutVideo
        key={state}
        performer={performer}
        text="Sent a video that takes too long to prepare, and the link is used up. Make a new one, and ask for the video in 1080p."
      >
        <ConfirmButton
          label={`Clear away the greeting from ${performer}`}
          title={`Clear away the greeting from ${performer}?`}
          body="Nothing is lost: there is no video that anybody could use."
          messages={greetingDeleted(performer)}
          onConfirm={onRemove}
        >
          Clear away
        </ConfirmButton>
      </GreetingWithoutVideo>
    );
  }
  const isPreparing = state === GREETING_STATE.PREPARING || !linkExpiresAt;
  return (
    <GreetingWithoutVideo
      performer={performer}
      text={
        isPreparing
          ? 'Has sent a video. We are preparing it.'
          : `Has a link, good until ${formatWhen(linkExpiresAt, preferences)}`
      }
    >
      <ConfirmButton
        label={`Take back the link for ${performer}`}
        title={`Take back the link for ${performer}?`}
        body="It stops working at once, also for a video that is on its way."
        danger
        messages={greetingLinkRemoved(performer)}
        onConfirm={onRemove}
      >
        Take back
      </ConfirmButton>
    </GreetingWithoutVideo>
  );
};

const GreetingWithoutVideo = ({
  performer,
  text,
  children,
}: {
  performer: string;
  text: string;
  children: ReactNode;
}) => (
  <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
    <div className="min-w-0 grow basis-48">
      <h3 className="text-[1.0625rem] font-bold break-words">{performer}</h3>
      <p className="text-mute">{text}</p>
    </div>
    {children}
  </div>
);

const ArrivedGreeting = ({
  greeting,
  video,
  inSeries,
  mayChange,
  onChange,
  onRemove,
}: Omit<GreetingProps, 'preferences'> & { video: Json<ShownVideo> }) => {
  const { performer, state } = greeting;
  const isShown = state === GREETING_STATE.SHOWN;
  const [typedWords, setTypedWords] = useState(video.words ?? '');
  const [onAllDates, setOnAllDates] = useState(greeting.onAllDates);
  const { busy, error, run, pressed } = useAction();
  const words = typedWords.trim() || null;
  const isUnchanged = words === video.words && onAllDates === greeting.onAllDates;

  const save = (shown: boolean) =>
    void run(() => onChange({ shown, onAllDates, words }), greetingSaved(performer, shown), {
      buttonName: shown ? undefined : BUTTON_NAME.HIDE,
    });
  const showLabel = isShown ? 'Save' : 'Show it';
  return (
    <div className="grid gap-4">
      <div>
        <h3 className="text-[1.0625rem] font-bold break-words">{performer} sent a greeting</h3>
        <p className="text-mute">
          {isShown ? 'Buyers see it on the page of this event.' : 'Only you see it so far.'}
        </p>
      </div>
      <VideoPlayer
        video={video}
        transcript={mayChange ? null : video.words}
        name={`the greeting from ${performer}`}
      />
      {mayChange && (
        <TextArea
          label="What is said in it, optional"
          rows={2}
          maxLength={MAX_VIDEO_WORDS}
          value={typedWords}
          hint="Plain text, under the video, for people who cannot hear it."
          onChange={(event) => setTypedWords(event.target.value)}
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
            disabled={busy || (isShown && isUnchanged)}
            aria-label={`${showLabel}: the greeting from ${performer}`}
            onClick={() => save(true)}
          >
            {showLabel}
          </Button>
        )}
        {mayChange && isShown && (
          <TextButton
            busy={busy && pressed === BUTTON_NAME.HIDE}
            disabled={busy}
            aria-label={`Stop showing it: the greeting from ${performer}`}
            onClick={() => save(false)}
          >
            Stop showing it
          </TextButton>
        )}
        <DeleteGreeting performer={performer} disabled={busy} onRemove={onRemove} />
      </div>
    </div>
  );
};

const DeleteGreeting = ({
  performer,
  disabled,
  onRemove,
}: {
  performer: string;
  disabled: boolean;
} & Pick<GreetingProps, 'onRemove'>) => (
  <ConfirmButton
    label={`Do not use it: the greeting from ${performer}`}
    title={`Delete the greeting from ${performer}?`}
    body="The video is gone for good. For another one, make a new link."
    confirmLabel="Delete it"
    danger
    disabled={disabled}
    messages={greetingDeleted(performer)}
    onConfirm={onRemove}
  >
    Do not use it
  </ConfirmButton>
);
