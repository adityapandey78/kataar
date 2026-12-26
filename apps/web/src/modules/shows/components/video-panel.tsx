'use client';
import { useState } from 'react';
import type { Json, Video } from '@kataar/shared';
import { NothingYet } from '@/common/components/panel';
import { VideoPlayer } from '@/common/components/video-player';
import { EditablePanel } from '@/modules/shows/components/editable-panel';
import { SavingForm } from '@/modules/shows/components/inline-form';
import { VideoField } from '@/modules/shows/components/video-field';
import { videoRemoved, videoSaved } from '@/modules/shows/helpers/video-messages';
import { useVideoUpload } from '@/modules/shows/hooks/use-video-upload';
import type { OpenInlineForm, VideoPanelProps } from '@/modules/shows/types/components';

export const VideoPanel = (props: VideoPanelProps) => {
  const {
    event: { name, video },
    mayChange,
  } = props;
  return (
    <EditablePanel
      title="Video"
      what="the video"
      mayChange={mayChange}
      renderForm={(inlineForm) => <VideoForm {...props} {...inlineForm} />}
    >
      {video ? (
        <div className="border-t border-line pt-4">
          <VideoPlayer
            key={video.id}
            video={video}
            transcript={video.words}
            name={`the video of ${name}`}
          />
        </div>
      ) : (
        <NothingYet title="No video yet">
          {mayChange && 'Up to a minute of last year, or a trailer. It never plays by itself.'}
        </NothingYet>
      )}
    </EditablePanel>
  );
};

const VideoForm = ({
  event: { id, name, video: savedVideo },
  onSave,
  onPutBack,
  formRef,
  closeForm,
}: VideoPanelProps & OpenInlineForm) => {
  const [form, setForm] = useState<{ video: Json<Video> | null; videoWords: string }>({
    video: savedVideo,
    videoWords: savedVideo?.words ?? '',
  });
  const change = (part: Partial<typeof form>) => setForm((current) => ({ ...current, ...part }));
  const upload = useVideoUpload((video) => change({ video }));

  const { video, videoWords } = form;
  const words = videoWords.trim() || null;
  const isUnchanged =
    video?.id === savedVideo?.id && (video === null || words === savedVideo?.words);
  const putBack =
    savedVideo && (() => onPutBack({ videoId: savedVideo.id, words: savedVideo.words }));
  return (
    <SavingForm
      formRef={formRef}
      disabled={upload.progress !== null || isUnchanged}
      messages={video ? videoSaved(name) : videoRemoved({ id, name }, putBack)}
      save={() => onSave({ videoId: video?.id ?? null, words: video && words })}
      closeForm={closeForm}
    >
      <VideoField video={video} words={videoWords} upload={upload} onChange={change} />
    </SavingForm>
  );
};
