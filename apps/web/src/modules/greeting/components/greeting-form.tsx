import { type GreetingInvitation, type Json, MEDIA_FILE_STATUS, VIDEO_TYPES } from '@kataar/shared';
import { FileField } from '@/common/components/file-field';
import { UPLOAD_STEP } from '@/common/constants/progress';
import { formatDateTime } from '@/common/helpers/format';
import { refusedVideo, VIDEO_LIMITS } from '@/common/helpers/video-file';
import type { FileUpload } from '@/common/types/hooks';

export const GreetingForm = ({
  invitation: { performer, organizer, event, file, expiresAt },
  upload,
}: {
  invitation: Json<GreetingInvitation>;
  upload: FileUpload;
}) => {
  const refusal =
    file?.status === MEDIA_FILE_STATUS.REFUSED && upload.progress === null
      ? refusedVideo(file.problem)
      : null;
  return (
    <>
      <p className="text-lg leading-snug">
        {performer}, <strong className="break-words">{organizer}</strong> asks you for a short
        video. Say hello to the people who are coming.
      </p>
      <p className="mt-2 text-mute">
        {formatDateTime(event.startsAt, event.timezone)}, {event.venue}
      </p>
      <ul className="mt-6 mb-8 grid list-disc gap-1.5 pl-5">
        <li>
          {organizer} looks at it first. After that anybody can see it on the page of the event, and
          of every other date of it.
        </li>
        <li>Use only your own pictures and music.</li>
        <li>This link takes one video, until {formatDateTime(expiresAt, event.timezone)}.</li>
      </ul>
      <FileField
        label="Your video"
        chooseLabel="Choose or film a video"
        types={VIDEO_TYPES}
        hint={`${VIDEO_LIMITS}.`}
        upload={{ ...upload, error: upload.error ?? refusal }}
        progressText={{
          [UPLOAD_STEP.SENDING]: 'Sending your video. Keep this page open',
          [UPLOAD_STEP.CHECKING]: 'Almost there. Keep this page open',
        }}
      />
    </>
  );
};
