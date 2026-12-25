import type { Metadata } from 'next';
import { BUYER_HOMES, pathWithin, single } from '@/common/helpers/sign-in-path';
import { SignInPage } from '@/modules/auth/pages/sign-in-page';

export const metadata: Metadata = { title: 'Sign in' };

const Page = async ({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) => {
  return (
    <SignInPage
      storeName={null}
      returnTo={pathWithin(BUYER_HOMES, single((await searchParams).next))}
    />
  );
};

export default Page;
