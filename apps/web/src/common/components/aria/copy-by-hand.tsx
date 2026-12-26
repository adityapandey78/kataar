'use client';
import { Dialog } from 'react-aria-components/Dialog';
import { Popover } from 'react-aria-components/Popover';
import { AriaProviders } from '@/common/components/aria/drop';
import type { CopyByHandProps } from '@/common/types/components';
import '@/common/components/messages.css';

export const CopyByHand = ({ value, buttonRef, onCopied, onClose }: CopyByHandProps) => {
  return (
    <AriaProviders>
      <Popover
        data-over=""
        triggerRef={buttonRef}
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
    </AriaProviders>
  );
};
