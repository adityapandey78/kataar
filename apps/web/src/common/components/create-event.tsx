import { ButtonLink } from '@/common/components/button';
import { Plus } from '@/common/components/icons';

export const CreateEvent = () => (
  <ButtonLink href="/dashboard/shows/new">
    <Plus className="size-4" />
    Create event
  </ButtonLink>
);
