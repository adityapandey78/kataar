'use client';
import { EVENT_CATEGORY, EXPLORE_STATE } from '@kataar/shared';
import { Notice } from '@/common/components/notice';
import { Panel } from '@/common/components/panel';
import { TextButton } from '@/common/components/text-button';
import { NOTICE_TONE } from '@/common/constants/looks';
import { useAction } from '@/common/hooks/use-action';
import {
  exploreSalesText,
  exploreStandingText,
  shelfText,
} from '@/modules/shows/helpers/explore-text';
import { exploreSaved } from '@/modules/shows/helpers/show-messages';
import { listCurrentExploreCategories } from '@/modules/shows/helpers/type-choice';
import type { ExplorePanelProps } from '@/modules/shows/types/components';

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
}: ExplorePanelProps) => {
  const { busy, error, run } = useAction();
  const { title, text } = exploreStandingText(
    explore,
    event.category === EVENT_CATEGORY.OTHER ? [] : listCurrentExploreCategories(event),
    place?.city ?? null,
  );
  const salesText = exploreSalesText(fromExplore, sold);
  const isOff = explore.state === EXPLORE_STATE.OFF;
  return (
    <Panel title="Explore">
      <div className="border-t border-line pt-4">
        <p className="text-lg font-bold">{title}</p>
        <p className="max-w-xl text-mute">{text}</p>
        {place && <p className="mt-2 max-w-xl text-mute">{shelfText(place, starts)}</p>}
        {salesText && <p className="figures mt-2 font-semibold">{salesText}</p>}
        {/* While Kataar keeps it off, their own wish changes nothing */}
        {mayChange && explore.state !== EXPLORE_STATE.TAKEN_OFF && (
          <TextButton
            disabled={busy}
            onClick={() => void run(() => onSave(isOff), exploreSaved(name, isOff))}
          >
            {isOff ? 'Show it on Explore' : 'Take it off Explore'}
          </TextButton>
        )}
        {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
      </div>
    </Panel>
  );
};
