import type { Metadata } from 'next';
import { Empty } from '@/common/components/empty';
import { Page } from '@/common/components/page';
import { ActionLink } from '@/common/components/text-button';
import { EMPTY_REASON, EMPTY_SIZE } from '@/common/constants/looks';
import { ROUTE } from '@/common/constants/routes';

export const metadata: Metadata = { title: 'Not found' };

/** Here, and not in the site's own page for this, so that the bar stays. */
const NowherePage = () => {
  return (
    <Page>
      <Empty
        as="h1"
        size={EMPTY_SIZE.PART}
        line={EMPTY_REASON.NO_MATCH}
        title="We could not find this page"
        action={<ActionLink href={ROUTE.DASHBOARD}>Back to today</ActionLink>}
      >
        The link may be old, or have a letter missing.
      </Empty>
    </Page>
  );
};

export default NowherePage;
