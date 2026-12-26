'use client';
import { useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { STEP, type Step } from '@/modules/shows/constants/wizard-step';
import { findFirstUnfinishedStep } from '@/modules/shows/helpers/event-errors';
import type { EventForm } from '@/modules/shows/types/helpers';
import type { Venue } from '@/modules/shows/types/services';

/** Which step is shown. The address says it, so that Back leads through the steps. */
export const useWizardSteps = (form: EventForm, venue: Venue | null) => {
  const requestedStep = useSearchParams().get('step');
  const [now, setNow] = useState(() => Date.now());
  const headingRef = useRef<HTMLHeadingElement>(null);
  const step = findFirstUnfinishedStep(requestedStep, form, venue, now);
  const lastStep = findFirstUnfinishedStep(STEP.REVIEW, form, venue, now);

  // The address may ask for a step that cannot be shown yet. Left alone, it would jump there once it can.
  useEffect(() => {
    if (requestedStep !== null && requestedStep !== step) {
      window.history.replaceState(window.history.state, '', addressOf(step));
    }
  }, [requestedStep, step]);

  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) {
      return;
    }
    shownStep.current = step;
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [step]);

  const goToStep = (nextStep: Step) => {
    // Back to where one came from is the browser's Back, so that Back never goes round in circles
    if (window.history.state?.from === nextStep) {
      window.history.back();
    } else {
      window.history.pushState({ inside: true, from: step }, '', addressOf(nextStep));
    }
  };
  /** Times pass while somebody types, so what is right is found out again by the clock of this moment. */
  const refreshNow = () => {
    const moment = Date.now();
    setNow(moment);
    return moment;
  };
  return { step, lastStep, now, setNow, refreshNow, headingRef, goToStep };
};

const addressOf = (step: Step): string => {
  const { pathname, search } = window.location;
  const params = new URLSearchParams(search);
  if (step === STEP.DETAILS) {
    params.delete('step');
  } else {
    params.set('step', step);
  }
  return params.size > 0 ? `${pathname}?${params}` : pathname;
};
