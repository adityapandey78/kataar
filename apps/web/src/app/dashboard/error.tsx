'use client';
import { Button } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { Page } from '@/common/components/page';

/** One page broke. The bar around it still works. */
const DashboardErrorPage = () => {
  return (
    <Page>
      <Empty
        as="h1"
        size="part"
        title="This page did not load"
        action={<Button onClick={() => window.location.reload()}>Try again</Button>}
      >
        Something went wrong on our side. Whatever you have saved is safe.
      </Empty>
    </Page>
  );
};

export default DashboardErrorPage;
