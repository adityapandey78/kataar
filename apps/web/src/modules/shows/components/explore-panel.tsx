'use client';
import type { EventCategory, EventType, ExploreStanding, Json } from '@kataar/shared';
import { Notice } from '@/common/components/notice';
import { Panel } from '@/common/components/panel';
import { TextButton } from '@/common/components/text-button';
import { useAction } from '@/common/hooks/use-action';
import { exploreWords } from '@/modules/shows/helpers/explore-words';
import { exploreSaved } from '@/modules/shows/helpers/says';
import { placesOf } from '@/modules/shows/helpers/type-choice';

interface Props {
  /** The event's name. */
  name: string;
  event: { type: EventType | null; category: EventCategory; suggestedType: string | null };
  explore: Json<ExploreStanding>;
  mayChange: boolean;
  onSave(onExplore: boolean): Promise<unknown>;
}

/** Whether strangers find an event, and why not. Its page and its sales do not depend on it. */
export function ExplorePanel({ name, event, explore, mayChange, onSave }: Props) {
  const { busy, error, run } = useAction();
  const { title, text } = exploreWords(explore, event.category === 'other' ? null : placesOf(event));
  const isOff = explore.state === 'off';
  return (
    <Panel title="Explore">
      <div className="border-t border-line pt-4">
        <p className="text-lg font-bold">{title}</p>
        <p className="max-w-xl text-mute">{text}</p>
        {/* While Kataar keeps it off, their own wish changes nothing */}
        {mayChange && explore.state !== 'taken_off' && (
          <TextButton disabled={busy} onClick={() => void run(() => onSave(isOff), exploreSaved(name, isOff))}>
            {isOff ? 'Show it on Explore' : 'Take it off Explore'}
          </TextButton>
        )}
        {error && <Notice tone="failed">{error}</Notice>}
      </div>
    </Panel>
  );
}
