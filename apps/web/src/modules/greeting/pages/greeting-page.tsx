'use client';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  type GreetingInvitation,
  type Json,
  MEDIA_FILE_STATUS,
  VIDEO_PROBLEM,
  VIDEO_TYPES,
} from '@kataar/shared';
import { FileField } from '@/common/components/file-field';
import { Waiting } from '@/common/components/waiting';
import { UPLOAD_STEP } from '@/common/constants/progress';
import { formatDateTime } from '@/common/helpers/format';
import { refusedVideo, VIDEO_LIMITS, videoProblem } from '@/common/helpers/video-file';
import { useAnswer } from '@/common/hooks/use-answer';
import { useFileUpload } from '@/common/hooks/use-file-upload';
import { linkQuestion, sendGreeting } from '@/modules/greeting/services/greeting-api';
import type { Link } from '@/modules/greeting/types/services';

const PREPARING_MS = 4_000;

/** Where a performer sends a greeting. The link is all they need. */
export const GreetingPage = ({ token }: { token: string }) => {
  // When the page was answered last before the video arrived. Until it hears more, however long that takes, the form must not come back
  const [answeredBefore, setAnsweredBefore] = useState<number>();
  const isChecking = (known: Link | undefined) =>
    known !== undefined &&
    (known.answered === answeredBefore ||
      known.invitation?.file?.status === MEDIA_FILE_STATUS.CHECKING);
  const {
    data: found,
    error,
    reload,
  } = useAnswer(linkQuestion(token), {
    fresh: true,
    every: (known) => isChecking(known) && PREPARING_MS,
  });
  const upload = useFileUpload({ problemOf: videoProblem, send: sendGreeting(token) }, () => {
    setAnsweredBefore(found?.answered);
    void reload();
  });
  const invitation = found?.invitation;
  const status = isChecking(found) ? 'checking' : invitation?.file?.status;

  if (!found) {
    return (
      <Frame title={error ? 'Your greeting' : null}>
        <Waiting what="your link" error={error} onRetry={reload} />
      </Frame>
    );
  }
  if (!invitation) {
    return (
      <Frame title="This link is over">
        <p className="text-lg">{found.refusal}</p>
      </Frame>
    );
  }
  const { performer, organizer, event, file, support } = invitation;
  if (status === MEDIA_FILE_STATUS.CHECKING || status === MEDIA_FILE_STATUS.READY) {
    return (
      <Frame title="Thank you">
        <output className="block text-lg">
          {status === MEDIA_FILE_STATUS.READY
            ? `Your video is there, ${performer}.`
            : `We have your video, ${performer}, and prepare it now. That takes a minute or two, and you can close this page.`}
        </output>
        <p className="mt-3 text-mute">
          {organizer} looks at it first. After that it can stand on the page of {event.name}, and of
          every other date of it.
        </p>
        <p className="mt-3 text-mute">
          You want it back? Ask {organizer} to delete it. If they do not answer, write to{' '}
          <a href={`mailto:${support}`} className="underline underline-offset-4">
            {support}
          </a>
          .
        </p>
      </Frame>
    );
  }
  if (file?.status === MEDIA_FILE_STATUS.REFUSED && file.problem === VIDEO_PROBLEM.TOO_SLOW) {
    return (
      <Frame title="We could not use your video">
        <p className="text-lg">
          Preparing it takes longer than we can give it, and this link was good for one video.
        </p>
        <p className="mt-3 text-mute">
          Ask {organizer} for a new link, and save the video in 1080p with 30 pictures a second
          before you send it.
        </p>
      </Frame>
    );
  }
  // Of the last file, until the next one is on its way
  const refused =
    file?.status === MEDIA_FILE_STATUS.REFUSED && upload.progress === null
      ? refusedVideo(file.problem)
      : null;
  return (
    <Frame title={`A greeting for ${event.name}`}>
      <p className="text-lg leading-snug">
        {performer}, <strong className="break-words">{organizer}</strong> asks you for a short
        video. Say hello to the people who are coming.
      </p>
      <About event={event} />
      <ul className="mt-6 mb-8 grid list-disc gap-1.5 pl-5">
        <li>
          {organizer} looks at it first. After that anybody can see it on the page of the event, and
          of every other date of it.
        </li>
        <li>Use only your own pictures and music.</li>
        <li>
          This link takes one video, until {formatDateTime(invitation.expiresAt, event.timezone)}.
        </li>
      </ul>
      <FileField
        label="Your video"
        choose="Choose or film a video"
        types={VIDEO_TYPES}
        hint={`${VIDEO_LIMITS}.`}
        upload={{ ...upload, error: upload.error ?? refused }}
        doing={{
          [UPLOAD_STEP.SENDING]: 'Sending your video. Keep this page open',
          [UPLOAD_STEP.CHECKING]: 'Almost there. Keep this page open',
        }}
      />
    </Frame>
  );
};

const About = ({
  event: { startsAt, timezone, venue },
}: Pick<Json<GreetingInvitation>, 'event'>) => (
  <p className="mt-2 text-mute">
    {formatDateTime(startsAt, timezone)}, {venue}
  </p>
);

const Frame = ({ title, children }: { title: string | null; children: ReactNode }) => {
  const heading = useRef<HTMLHeadingElement>(null);
  const before = useRef(title);
  useEffect(() => {
    // What had the keyboard went away with the form. The heading says what came instead
    if (before.current && before.current !== title && document.activeElement === document.body) {
      heading.current?.focus();
    }
    before.current = title;
  }, [title]);
  if (title === null) {
    return children;
  }
  return (
    <div className="mx-auto w-full max-w-[42rem] px-5 pt-28 lg:pt-36">
      <h1
        ref={heading}
        tabIndex={-1}
        className="display mb-7 text-[clamp(2.75rem,10vw,4.5rem)] break-words outline-none"
      >
        {title}
      </h1>
      {children}
    </div>
  );
};
