'use client';
import { useState } from 'react';
import type { Json, ShownVideo, Video } from '@kataar/shared';
import { Notice } from '@/common/components/notice';
import { NothingYet, Panel } from '@/common/components/panel';
import { VideoPlayer } from '@/common/components/video-player';
import { NOTICE_TONE } from '@/common/constants/looks';
import { useAction } from '@/common/hooks/use-action';
import { ChangeButton, SaveOrCancel } from '@/modules/shows/components/in-place';
import { VideoField } from '@/modules/shows/components/video-field';
import { videoSaved, videoTakenAway } from '@/modules/shows/helpers/video-says';
import { useInPlace } from '@/modules/shows/hooks/use-in-place';
import { useVideoUpload } from '@/modules/shows/hooks/use-video-upload';
import type { WhichDates } from '@/modules/shows/services/shows-api';
import type { VideoChange } from '@/modules/shows/services/videos-api';

interface Props {
  event: { id: string; name: string; video: Json<ShownVideo> | null };
  mayChange: boolean;
  /** Answers for which dates it was saved. */
  onSave(change: VideoChange): Promise<WhichDates>;
  /** For this date only. */
  onPutBack(before: VideoChange): Promise<unknown>;
}

/** The video of an event that is on sale. It can be changed at any time, and no ticket depends on it. */
export const VideoPanel = ({
  event: { id, name, video: saved },
  mayChange,
  onSave,
  onPutBack,
}: Props) => {
  const [changing, setChanging] = useState(false);
  const [draft, setDraft] = useState<{ video: Json<Video> | null; videoWords: string }>({
    video: null,
    videoWords: '',
  });
  const change = (part: Partial<typeof draft>) => setDraft((now) => ({ ...now, ...part }));
  const upload = useVideoUpload((video) => change({ video }));
  const { busy, error, run, clearError } = useAction();
  const { form, opener } = useInPlace(changing);

  if (!changing) {
    const open = () => {
      setDraft({ video: saved, videoWords: saved?.words ?? '' });
      setChanging(true);
    };
    return (
      <Panel
        title="Video"
        aside={mayChange && <ChangeButton ref={opener} what="the video" onClick={open} />}
      >
        {saved ? (
          <div className="border-t border-line pt-4">
            <VideoPlayer
              key={saved.id}
              video={saved}
              words={saved.words}
              name={`the video of ${name}`}
            />
          </div>
        ) : (
          <NothingYet title="No video yet">
            {mayChange && 'Up to a minute of last year, or a trailer. It never plays by itself.'}
          </NothingYet>
        )}
      </Panel>
    );
  }

  const { video, videoWords } = draft;
  const words = videoWords.trim() || null;
  const close = () => {
    upload.stop();
    clearError();
    setChanging(false);
  };
  const putBack = saved && (() => onPutBack({ videoId: saved.id, words: saved.words }));
  const isAsItWas = video?.id === saved?.id && (video === null || words === saved?.words);
  return (
    <Panel title="Video">
      <form
        ref={form}
        className="grid gap-4 border-t border-line pt-4"
        onSubmit={async (submitted) => {
          submitted.preventDefault();
          if (
            await run(
              () => onSave({ videoId: video?.id ?? null, words: video && words }),
              video ? videoSaved(name) : videoTakenAway({ id, name }, putBack),
            )
          ) {
            close();
          }
        }}
      >
        <VideoField video={video} words={videoWords} upload={upload} onChange={change} />
        {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
        <SaveOrCancel
          busy={busy}
          disabled={upload.progress !== null || isAsItWas}
          onCancel={close}
        />
      </form>
    </Panel>
  );
};
