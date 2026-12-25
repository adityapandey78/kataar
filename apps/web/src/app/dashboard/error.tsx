'use client';
import { Button } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { Page } from '@/common/components/page';
import { EMPTY_SIZE } from '@/common/constants/looks';

/** One page broke. The bar around it still works. */
const DashboardErrorPage = () => {
  return (
    <Page>
      <Empty
        as="h1"
        size={EMPTY_SIZE.PART}
        title="This page did not load"
        action={<Button onClick={() => window.location.reload()}>Try again</Button>}
      >
        Something went wrong on our side. Whatever you have saved is safe.
      </Empty>
    </Page>
  );
};

export default DashboardErrorPage;
