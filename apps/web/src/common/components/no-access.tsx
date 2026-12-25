import { Empty } from '@/common/components/empty';
import { Page } from '@/common/components/page';
import { ActionLink } from '@/common/components/text-button';
import { EMPTY_REASON, EMPTY_SIZE } from '@/common/constants/looks';

interface Props {
  to?: string;
  cannot?: string;
  who?: string;
}

/** For a page opened by its address that the person's role does not cover. */
export const NoAccess = (props: Props) => (
  <Page>
    <NoAccessHere as="h1" {...props} />
  </Page>
);

/** The same under a title and tabs that stay, as in the settings. */
export const NoAccessHere = ({
  to,
  cannot = `see ${to}`,
  who = 'An owner or admin can change that.',
  as,
}: Props & { as?: 'h1' }) => (
  <Empty
    as={as}
    size={as && EMPTY_SIZE.PART}
    line={EMPTY_REASON.NOT_ALLOWED}
    title={`Your role cannot ${cannot}`}
    action={<ActionLink href="/dashboard">Back to today</ActionLink>}
  >
    {who}
  </Empty>
);
