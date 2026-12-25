import { useId } from 'react';
import type { EventDetails, Json } from '@kataar/shared';
import { VideoPlayer } from '@/common/components/video-player';

/** The video of an event, and what its performers say. Nothing loads before somebody presses play, and there may be none of it. */
export const EventVideos = ({
  event: { name, video, greetings },
}: {
  event: Pick<Json<EventDetails>, 'name' | 'video' | 'greetings'>;
}) => {
  const id = useId();
  // ponytail: an API that is one release older leaves them out. Take `??` away here and in `search-engines.ts` with the next one
  const all = greetings ?? [];
  return (
    <>
      {video && (
        <section aria-label="Video" className="mt-10">
          <VideoPlayer
            key={video.id}
            video={video}
            words={video.words}
            name={`the video of ${name}`}
          />
        </section>
      )}
      {all.length > 0 && (
        <section aria-labelledby={id} className="mt-10">
          <h2 id={id} className="text-2xl font-bold tracking-[-0.02em]">
            {all.length === 1 ? 'A greeting' : 'Greetings'}
          </h2>
          <ul className="mt-3 grid gap-8">
            {all.map(({ id: greetingId, performer, video: greeting }) => (
              <li key={greetingId}>
                <h3 className="mb-2 text-lg font-semibold break-words">{performer}</h3>
                <VideoPlayer
                  video={greeting}
                  words={greeting.words}
                  name={`the greeting from ${performer}`}
                />
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
};
