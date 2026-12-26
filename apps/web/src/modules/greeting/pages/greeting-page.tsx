'use client';
import {
  type GreetingInvitation,
  type Json,
  MEDIA_FILE_STATUS,
  VIDEO_PROBLEM,
} from '@kataar/shared';
import { LoadingOrError } from '@/common/components/waiting';
import { GreetingForm } from '@/modules/greeting/components/greeting-form';
import { GreetingFrame } from '@/modules/greeting/components/greeting-frame';
import { useGreetingLink } from '@/modules/greeting/hooks/use-greeting-link';

export const GreetingPage = ({ token }: { token: string }) => {
  const { link, videoStatus, error, reload, upload } = useGreetingLink(token);

  // The same frame every time, because it moves the keyboard to a new heading
  if (!link) {
    return (
      <GreetingFrame title={error ? 'Your greeting' : null}>
        <LoadingOrError what="your link" error={error} onRetry={reload} />
      </GreetingFrame>
    );
  }
  const { invitation, refusal } = link;
  if (!invitation) {
    return (
      <GreetingFrame title="This link is over">
        <p className="text-lg">{refusal}</p>
      </GreetingFrame>
    );
  }
  if (videoStatus === MEDIA_FILE_STATUS.CHECKING || videoStatus === MEDIA_FILE_STATUS.READY) {
    return (
      <GreetingFrame title="Thank you">
        <SentText invitation={invitation} isReady={videoStatus === MEDIA_FILE_STATUS.READY} />
      </GreetingFrame>
    );
  }
  const { file, event, organizer } = invitation;
  const isTooSlowToPrepare =
    file?.status === MEDIA_FILE_STATUS.REFUSED && file.problem === VIDEO_PROBLEM.TOO_SLOW;
  if (isTooSlowToPrepare) {
    return (
      <GreetingFrame title="We could not use your video">
        <TooSlowText organizer={organizer} />
      </GreetingFrame>
    );
  }
  return (
    <GreetingFrame title={`A greeting for ${event.name}`}>
      <GreetingForm invitation={invitation} upload={upload} />
    </GreetingFrame>
  );
};

const SentText = ({
  invitation: { performer, organizer, event, support },
  isReady,
}: {
  invitation: Json<GreetingInvitation>;
  isReady: boolean;
}) => (
  <>
    <output className="block text-lg">
      {isReady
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
  </>
);

const TooSlowText = ({ organizer }: { organizer: string }) => (
  <>
    <p className="text-lg">
      Preparing it takes longer than we can give it, and this link was good for one video.
    </p>
    <p className="mt-3 text-mute">
      Ask {organizer} for a new link, and save the video in 1080p with 30 pictures a second before
      you send it.
    </p>
  </>
);
