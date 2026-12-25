'use client';
import type { RefObject } from 'react';
import { Dialog } from 'react-aria-components/Dialog';
import { Popover } from 'react-aria-components/Popover';
import { Ours } from '@/common/components/aria/drop';
import '@/common/components/messages.css';

interface Props {
  value: string;
  button: RefObject<HTMLButtonElement | null>;
  onCopied(): void;
  onClose(): void;
}

/** What could not be copied, selected under its button. */
export const CopyByHand = ({ value, button, onCopied, onClose }: Props) => {
  return (
    <Ours>
      <Popover
        data-over=""
        triggerRef={button}
        isOpen
        onOpenChange={onClose}
        placement="bottom start"
        offset={4}
        className="note copy-note"
      >
        <Dialog aria-label="Copy it from here">
          <label>
            Copy it from here
            {/* The browser takes what is selected after `copy`, so the box may not go at once */}
            <input
              readOnly
              // oxlint-disable-next-line jsx-a11y/no-autofocus -- somebody just asked for it, and it is selected for them
              autoFocus
              value={value}
              onFocus={(event) => event.currentTarget.select()}
              onCopy={() => setTimeout(onCopied, 0)}
            />
          </label>
        </Dialog>
      </Popover>
    </Ours>
  );
};
