'use client';
import { Panel } from '@/common/components/panel';
import { ChangeButton } from '@/modules/shows/components/inline-form';
import { useInlineEdit } from '@/modules/shows/hooks/use-inline-edit';
import type { EditablePanelProps } from '@/modules/shows/types/components';

export const EditablePanel = ({
  title,
  what,
  mayChange,
  openRequestCount,
  renderForm,
  children,
}: EditablePanelProps) => {
  const { isOpen, openForm, closeForm, formRef, openerRef } = useInlineEdit(openRequestCount);
  if (isOpen) {
    return <Panel title={title}>{renderForm({ formRef, closeForm })}</Panel>;
  }
  return (
    <Panel
      title={title}
      aside={mayChange && <ChangeButton ref={openerRef} what={what} onClick={openForm} />}
    >
      {children}
    </Panel>
  );
};
