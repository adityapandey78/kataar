'use client';
import type { ReactNode } from 'react';
import { Button } from 'react-aria-components/Button';
import { Dialog, DialogTrigger } from 'react-aria-components/Dialog';
import { OverlayArrow, Popover } from 'react-aria-components/Popover';
import { AriaProviders } from '@/common/components/aria/drop';
import { Help as QuestionMark } from '@/common/components/icons';
import '@/common/components/messages.css';

/** The arrow, 7px high, ends 2px from the icon. The button around the icon is 13px larger on each side, for fingers. */
const GAP = 9 - 13;
const SCREEN_MARGIN = 8;
/** Half an arrow and the round corner: nearer to the end of the note there is nothing to stand on. */
const MIN_ARROW_OFFSET = 13;

/** It is pressed and never pointed at, so it works the same under a finger. */
export const Help = ({
  about,
  children,
}: {
  /** With its article: "a payout" */
  about: string;
  children: ReactNode;
}) => {
  return (
    <AriaProviders>
      <DialogTrigger>
        <Button aria-label={`What is ${about}?`} className="help">
          <QuestionMark className="size-[1.125rem]" />
        </Button>
        <Popover
          data-over=""
          placement="top"
          offset={GAP}
          containerPadding={SCREEN_MARGIN}
          arrowBoundaryOffset={MIN_ARROW_OFFSET}
          className="note help-note"
        >
          <OverlayArrow className="note-tip" />
          <Dialog aria-label={`What is ${about}?`}>{children}</Dialog>
        </Popover>
      </DialogTrigger>
    </AriaProviders>
  );
};
