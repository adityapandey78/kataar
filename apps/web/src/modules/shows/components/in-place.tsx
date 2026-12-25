import type { Ref } from 'react';
import { Button } from '@/common/components/button';
import { Edit } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { BUTTON_SIZE } from '@/common/constants/looks';

// For panels whose words turn into a form and back (`useInPlace`)

export const ChangeButton = ({
  ref,
  what,
  onClick,
}: {
  ref: Ref<HTMLButtonElement>;
  /** As in "Change when sales open". */ what: string;
  onClick(): void;
}) => (
  <TextButton ref={ref} aria-label={`Change ${what}`} onClick={onClick}>
    <Edit />
    Change
  </TextButton>
);

export const SaveOrCancel = ({
  busy,
  disabled,
  describedBy,
  onCancel,
}: {
  busy: boolean;
  disabled: boolean;
  describedBy?: string;
  onCancel(): void;
}) => (
  <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
    <Button
      type="submit"
      size={BUTTON_SIZE.SMALL}
      busy={busy}
      disabled={disabled}
      aria-describedby={describedBy}
    >
      Save
    </Button>
    <TextButton disabled={busy} onClick={onCancel}>
      Cancel
    </TextButton>
  </div>
);
