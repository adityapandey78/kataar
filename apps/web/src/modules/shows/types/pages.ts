import type { ReactNode, Ref } from 'react';
import type { Picture } from '@kataar/shared';
import type { Sales } from '@/common/types/services';
import type { useSeriesScope } from '@/modules/shows/hooks/use-series-scope';
import type { EventForm } from '@/modules/shows/types/helpers';
import type { Setup, Venue } from '@/modules/shows/types/services';

export interface ShowVideosProps {
  show: Pick<Sales['show'], 'id' | 'name' | 'status'>;
  performers: Sales['performers'];
  mayChange: boolean;
  /** It is over or cancelled. */
  hasEnded: boolean;
  ask: ReturnType<typeof useSeriesScope>['ask'];
}

export interface FrameProps {
  title: ReactNode;
  seed: string;
  name?: string;
  picture?: Picture | null;
  caption?: ReactNode;
  bar: ReactNode;
  heading: string;
  headingRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}

export interface EventWizardProps {
  title: string;
  note?: string;
  initial: EventForm;
  /** The draft that is changed, as it was opened; null for a new event. */
  draft: Pick<Setup, 'id' | 'version' | 'startsAt' | 'seriesId' | 'isPass'> | null;
  /** So many coming dates of its series are draftCount, this one included. */
  draftCount?: number;
  passFor?: string;
  venues: Venue[] | undefined;
  /** Both only for a page that opens the form before the venues are here. */
  venuesError?: string | null;
  onRetryVenues?(): unknown;
}
