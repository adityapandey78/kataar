import { type Json, MAX_VIDEO_WORDS, type Video, VIDEO_TYPES } from '@kataar/shared';
import { TextArea } from '@/common/components/field';
import { FileField } from '@/common/components/file-field';
import { Trash } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { VideoPlayer } from '@/common/components/video-player';
import { UPLOAD_STEP } from '@/common/constants/progress';
import { VIDEO_LIMITS } from '@/common/helpers/video-file';
import type { FileUpload } from '@/common/hooks/use-file-upload';
import { videoLeftOut } from '@/modules/shows/helpers/video-says';
import { useUndoOffer } from '@/modules/shows/hooks/use-undo-offer';

interface Props {
  video: Json<Video> | null;
  words: string;
  upload: FileUpload;
  onChange(change: { video?: Json<Video> | null; videoWords?: string }): void;
}

/** The one video of an event, and what is said in it. */
export const VideoField = ({ video, words, upload, onChange }: Props) => {
  const offerUndo = useUndoOffer();
  return (
    <div className="grid min-w-0 gap-4">
      <FileField
        label="Video, optional"
        choose={video ? 'Choose another video' : 'Choose a video'}
        types={VIDEO_TYPES}
        hint={`${VIDEO_LIMITS}. Last year's evening, or a trailer. It never plays by itself.`}
        upload={upload}
        doing={{
          [UPLOAD_STEP.SENDING]: 'Sending your video',
          [UPLOAD_STEP.CHECKING]: 'Being prepared. This takes a minute or two',
        }}
      />
      {video && (
        <>
          <VideoPlayer key={video.id} video={video} words={null} name="your video" />
          <TextArea
            label="What is said in it, optional"
            rows={3}
            maxLength={MAX_VIDEO_WORDS}
            value={words}
            hint="Plain text, under the video. For people who cannot hear it, or have the sound off."
            onChange={(event) => onChange({ videoWords: event.target.value })}
          />
          <div>
            <TextButton
              onClick={() => {
                upload.stop();
                onChange({ video: null, videoWords: '' });
                offerUndo(videoLeftOut(() => onChange({ video, videoWords: words })));
              }}
            >
              <Trash />
              Take the video away
            </TextButton>
          </div>
        </>
      )}
    </div>
  );
};
