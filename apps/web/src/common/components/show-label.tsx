import { type ShowState, showState, stateLabel } from '@/common/helpers/show-state';
import type { Show } from '@/common/services/sales';

const LOOKS: Readonly<Record<ShowState, string>> = {
  draft: 'text-mute',
  cancelled: 'text-mute',
  over: 'text-mute',
  started: 'text-mute',
  closed: 'text-mute',
  opens_later: '',
  sold_out: 'stamp my-1.5 px-2 py-1 text-[0.8125rem] leading-none uppercase',
  all_taken: 'text-alert',
  nearly_gone: 'text-alert',
  on_sale: '',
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
