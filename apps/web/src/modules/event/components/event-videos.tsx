import { useId } from 'react';
import type { EventDetails, Json } from '@kataar/shared';
import { VideoPlayer } from '@/common/components/video-player';

export const EventVideos = ({
  event: { name, video, greetings },
}: {
  event: Pick<Json<EventDetails>, 'name' | 'video' | 'greetings'>;
}) => {
  const id = useId();
  // ponytail: an API that is one release older leaves them out. Take `??` away here and in `search-engines.ts` with the next one
  const allGreetings = greetings ?? [];
  return (
    <>
      {video && (
        <section aria-label="Video" className="mt-10">
          <VideoPlayer
            key={video.id}
            video={video}
            transcript={video.words}
            name={`the video of ${name}`}
          />
        </section>
      )}
      {allGreetings.length > 0 && (
        <section aria-labelledby={id} className="mt-10">
          <h2 id={id} className="text-2xl font-bold tracking-[-0.02em]">
            {allGreetings.length === 1 ? 'A greeting' : 'Greetings'}
          </h2>
          <ul className="mt-3 grid gap-8">
            {allGreetings.map(({ id: greetingId, performer, video: greeting }) => (
              <li key={greetingId}>
                <h3 className="mb-2 text-lg font-semibold break-words">{performer}</h3>
                <VideoPlayer
                  video={greeting}
                  transcript={greeting.words}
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
