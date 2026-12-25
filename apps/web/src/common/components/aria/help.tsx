'use client';
import type { ReactNode } from 'react';
import { Button } from 'react-aria-components/Button';
import { Dialog, DialogTrigger } from 'react-aria-components/Dialog';
import { OverlayArrow, Popover } from 'react-aria-components/Popover';
import { Ours } from '@/common/components/aria/drop';
import { Help as Question } from '@/common/components/icons';
import '@/common/components/messages.css';

/** The arrow, 7px high, ends 2px from the icon. The button around the icon is 13px larger on each side, for fingers. */
const GAP = 9 - 13;
/** Kept free at the edge of the screen. */
const EDGE = 8;
/** Half an arrow and the round corner: nearer to the end of the note there is nothing to stand on. */
const CORNER = 13;

/** A question mark beside a word that needs a sentence. It is pressed and never pointed at, so it works the same under a finger. */
export const Help = ({
  about,
  children,
}: {
  /** With its article: "a payout" */ about: string;
  children: ReactNode;
}) => {
  return (
    <Ours>
      <DialogTrigger>
        <Button aria-label={`What is ${about}?`} className="help">
          <Question className="size-[1.125rem]" />
        </Button>
        <Popover
          data-over=""
          placement="top"
          offset={GAP}
          containerPadding={EDGE}
          arrowBoundaryOffset={CORNER}
          className="note help-note"
        >
          <OverlayArrow className="note-tip" />
          <Dialog aria-label={`What is ${about}?`}>{children}</Dialog>
        </Popover>
      </DialogTrigger>
    </Ours>
  );
};
