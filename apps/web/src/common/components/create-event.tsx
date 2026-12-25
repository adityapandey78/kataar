import { ButtonLink } from '@/common/components/button';
import { Plus } from '@/common/components/icons';
import { ROUTE } from '@/common/constants/routes';

export const CreateEvent = () => (
  <ButtonLink href={ROUTE.NEW_EVENT}>
    <Plus className="size-4" />
    Create event
  </ButtonLink>
);
