import { useId } from 'react';
import { Button } from '@/common/components/button';
import { useModal } from '@/common/components/dialog';
import { QueueDrawing } from '@/modules/demo/components/queue-drawing';
import { WELCOME } from '@/modules/demo/constants/demo';
import type { WelcomeProps } from '@/modules/demo/types/demo';

export const Welcome = ({ side, open, onClose }: WelcomeProps) => {
  const id = useId();
  const { dialogRef, cancelButtonRef } = useModal(open);
  const { title, text, button, tone } = WELCOME[side];
  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      className="ask"
      closedby="any"
      onClose={onClose}
    >
      <div className="ask-panel">
        {open && <QueueDrawing />}
        <h2
          id={`${id}-title`}
          className="display mt-6 text-[2.25rem] !leading-none lg:text-[2.75rem]"
        >
          {title}
        </h2>
        <p id={`${id}-text`} className="mt-4 text-[1.0625rem] leading-snug text-mute">
          {text}
        </p>
        <Button
          ref={cancelButtonRef}
          tone={tone}
          className="mt-8 w-full sm:w-auto"
          onClick={onClose}
        >
          {button}
        </Button>
      </div>
    </dialog>
  );
};
