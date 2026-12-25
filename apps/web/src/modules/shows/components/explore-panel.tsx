'use client';
import type {
  EventCategory,
  EventType,
  ExplorePlace,
  ExploreStanding,
  Json,
  Visit,
} from '@kataar/shared';
import { Notice } from '@/common/components/notice';
import { Panel } from '@/common/components/panel';
import { TextButton } from '@/common/components/text-button';
import { useAction } from '@/common/hooks/use-action';
import { exploreWords, fromExploreWords, shelfWords } from '@/modules/shows/helpers/explore-words';
import { exploreSaved } from '@/modules/shows/helpers/says';
import { standsIn } from '@/modules/shows/helpers/type-choice';

interface Props {
  /** The event's name. */
  name: string;
  event: { type: EventType | null; category: EventCategory; suggestedType: string | null } & Pick<
    Visit,
    'level' | 'weather'
  >;
  explore: Json<ExploreStanding>;
  /** Null while nobody can find it, and until that is known. */
  place: Json<ExplorePlace> | null;
  /** "Sat 2 Jan", or null once it has begun: some shelves are about certain days. */
  starts: string | null;
  sold: number;
  fromExplore: number;
  mayChange: boolean;
  onSave(onExplore: boolean): Promise<unknown>;
}

/** Whether strangers find an event, and why not. Its page and its sales do not depend on it. */
export const ExplorePanel = ({
  name,
  event,
  explore,
  place,
  starts,
  sold,
  fromExplore,
  mayChange,
  onSave,
}: Props) => {
  const { busy, error, run } = useAction();
  const { title, text } = exploreWords(
    explore,
    event.category === 'other' ? [] : standsIn(event),
    place?.city ?? null,
  );
  const began = fromExploreWords(fromExplore, sold);
  const isOff = explore.state === 'off';
  return (
    <Panel title="Explore">
      <div className="border-t border-line pt-4">
        <p className="text-lg font-bold">{title}</p>
        <p className="max-w-xl text-mute">{text}</p>
        {place && <p className="mt-2 max-w-xl text-mute">{shelfWords(place, starts)}</p>}
        {began && <p className="figures mt-2 font-semibold">{began}</p>}
        {/* While Kataar keeps it off, their own wish changes nothing */}
        {mayChange && explore.state !== 'taken_off' && (
          <TextButton
            disabled={busy}
            onClick={() => void run(() => onSave(isOff), exploreSaved(name, isOff))}
          >
            {isOff ? 'Show it on Explore' : 'Take it off Explore'}
          </TextButton>
        )}
        {error && <Notice tone="failed">{error}</Notice>}
      </div>
    </Panel>
  );
};
