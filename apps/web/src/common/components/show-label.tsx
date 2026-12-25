import { SHOW_STATE, type ShowState } from '@/common/constants/show-state';
import { showState, stateLabel } from '@/common/helpers/show-state';
import type { Show } from '@/common/services/sales';

const LOOKS: Readonly<Record<ShowState, string>> = {
  [SHOW_STATE.DRAFT]: 'text-mute',
  [SHOW_STATE.CANCELLED]: 'text-mute',
  [SHOW_STATE.OVER]: 'text-mute',
  [SHOW_STATE.STARTED]: 'text-mute',
  [SHOW_STATE.CLOSED]: 'text-mute',
  [SHOW_STATE.OPENS_LATER]: '',
  [SHOW_STATE.SOLD_OUT]: 'stamp my-1.5 px-2 py-1 text-[0.8125rem] leading-none uppercase',
  [SHOW_STATE.ALL_TAKEN]: 'text-alert',
  [SHOW_STATE.NEARLY_GONE]: 'text-alert',
  [SHOW_STATE.ON_SALE]: '',
};

export const ShowLabel = ({
  show,
  now,
  className = '',
}: {
  show: Show;
  now: string;
  className?: string;
}) => {
  const state = showState(show, now);
  return (
    <span className={`inline-block font-bold ${LOOKS[state]} ${className}`}>
      {stateLabel(state, show)}
    </span>
  );
};
