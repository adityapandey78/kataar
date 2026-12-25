import type { ReactNode, Ref } from 'react';
import type { Picture } from '@kataar/shared';
import type { Sales } from '@/common/types/services';
import type { useWhichDates } from '@/modules/shows/hooks/use-which-dates';
import type { EventForm } from '@/modules/shows/types/helpers';
import type { Setup, Venue } from '@/modules/shows/types/services';

export interface ShowVideosProps {
  show: Pick<Sales['show'], 'id' | 'name' | 'status'>;
  performers: Sales['performers'];
  /** Not once it is cancelled. */
  mayChange: boolean;
  /** It is over or cancelled. */
  hasEnded: boolean;
  ask: ReturnType<typeof useWhichDates>['ask'];
}

export interface FrameProps {
  title: ReactNode;
  /** What the poster is drawn from, and what it says. */
  seed: string;
  name?: string;
  picture?: Picture | null;
  /** Under the poster. */
  caption?: ReactNode;
  bar: ReactNode;
  heading: string;
  headingRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}

export interface EventWizardProps {
  title: string;
  /** Over the first step: what is filled in already, and what is not. */
  note?: string;
  initial: EventForm;
  /** The draft that is changed, as it was opened; null for a new event. */
  draft: Pick<Setup, 'id' | 'version' | 'startsAt' | 'seriesId' | 'isPass'> | null;
  /** So many coming dates of its series are drafts, this one included. */
  drafts?: number;
  /** One date of the series that this event will be a pass for. */
  passFor?: string;
  venues: Venue[] | undefined;
  venuesError: string | null;
  onRetryVenues(): unknown;
}
