import { ConfirmDialog } from '@/common/components/dialog';
import type { LeaveDialogProps } from '@/modules/shows/types/components';

export const LeaveDialog = ({ guard, body }: LeaveDialogProps) => (
  <ConfirmDialog
    open={guard.isAsking}
    danger
    title="Leave without saving?"
    body={body}
    confirmLabel="Leave"
    cancelLabel="Keep editing"
    onConfirm={guard.leave}
    onCancel={guard.stay}
  />
);
