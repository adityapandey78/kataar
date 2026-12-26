import type { MouseEvent } from 'react';
import { Page } from '@/common/components/page';
import { Poster } from '@/common/components/poster';
import { ActionLink } from '@/common/components/text-button';
import { ROUTE } from '@/common/constants/routes';
import { STEP, type Step } from '@/modules/shows/constants/wizard-step';
import type { FrameProps } from '@/modules/shows/types/pages';

export const STEP_HEADINGS: Readonly<Record<Step, string>> = {
  [STEP.DETAILS]: 'Your event',
  [STEP.VENUE]: 'Where is it?',
  [STEP.TICKETS]: 'What does it cost?',
  [STEP.REVIEW]: 'Ready?',
};

export const WizardPage = ({
  title,
  seed,
  name,
  picture,
  caption,
  bar,
  heading,
  headingRef,
  children,
}: FrameProps) => (
  <Page showId={seed}>
    <div className="grid gap-x-20 lg:grid-cols-[minmax(0,42rem)_minmax(0,20rem)] lg:justify-between">
      {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- it only keeps the keyboard where it is */}
      <div className="min-w-0" onMouseDown={keepFieldFocused}>
        <div className="mb-4 flex items-center justify-between gap-6">
          <h1 className="min-w-0 truncate text-lg font-bold">{title}</h1>
          <ActionLink href={ROUTE.EVENTS}>Cancel</ActionLink>
        </div>
        {bar}
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="display mt-9 mb-8 text-[clamp(3rem,13vw,4rem)] outline-none lg:mt-12 lg:text-[5rem]"
        >
          {heading}
        </h2>
        {children}
      </div>
      <aside aria-label="Its poster" className="max-lg:hidden">
        <div className="sticky top-10">
          <Poster seed={seed} name={name} picture={picture} className="aspect-[4/5] w-full" />
          {caption}
        </div>
      </aside>
    </div>
  </Page>
);

/**
 * Pressing a button must not leave the field first: an error would appear under that field, move the button away from
 * under the pointer, and the press would hit nothing.
 */
const keepFieldFocused = (event: MouseEvent) => {
  if (event.target instanceof Element && event.target.closest('button')) {
    event.preventDefault();
  }
};
