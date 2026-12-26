import type { Metadata } from 'next';
import { ORGANIZER_HOMES, pathWithin, firstValue } from '@/common/helpers/sign-in-path';
import { SignupPage } from '@/modules/auth/pages/signup-page';

export const metadata: Metadata = { title: 'Open your store' };

const Page = async ({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) => {
  return (
    <SignupPage returnTo={pathWithin(ORGANIZER_HOMES, firstValue((await searchParams).next))} />
  );
};

export default Page;
