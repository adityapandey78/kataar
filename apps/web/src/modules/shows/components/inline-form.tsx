import { Button } from '@/common/components/button';
import { Edit } from '@/common/components/icons';
import { Notice } from '@/common/components/notice';
import { TextButton } from '@/common/components/text-button';
import { BUTTON_SIZE, NOTICE_TONE } from '@/common/constants/looks';
import { useAction } from '@/common/hooks/use-action';
import type {
  ChangeButtonProps,
  InlineFormProps,
  SaveOrCancelProps,
  SavingFormProps,
} from '@/modules/shows/types/components';

export const ChangeButton = ({ ref, what, onClick }: ChangeButtonProps) => (
  <TextButton ref={ref} aria-label={`Change ${what}`} onClick={onClick}>
    <Edit />
    Change
  </TextButton>
);

const SaveOrCancel = ({ busy, disabled, describedBy, onCancel }: SaveOrCancelProps) => (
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

export const InlineForm = ({
  formRef,
  className = 'grid gap-4 border-t border-line pt-4',
  error,
  onSave,
  children,
  ...buttons
}: InlineFormProps) => (
  <form
    ref={formRef}
    className={className}
    onSubmit={(event) => {
      event.preventDefault();
      onSave();
    }}
  >
    {children}
    {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
    <SaveOrCancel {...buttons} />
  </form>
);

/** Closes once it is saved. */
export const SavingForm = <Answer,>({
  messages,
  save,
  closeForm,
  ...form
}: SavingFormProps<Answer>) => {
  const { busy, error, run } = useAction();
  const saveAndClose = async () => {
    if (await run(save, messages)) {
      closeForm();
    }
  };
  return (
    <InlineForm
      {...form}
      busy={busy}
      error={error}
      onSave={() => void saveAndClose()}
      onCancel={closeForm}
    />
  );
};
