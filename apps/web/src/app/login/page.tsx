import type { Metadata } from 'next';
import { ORGANIZER_HOMES, pathWithin, firstValue } from '@/common/helpers/sign-in-path';
import { LoginPage } from '@/modules/auth/pages/login-page';

export const metadata: Metadata = { title: 'Log in' };

const Page = async ({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) => {
  return (
    <LoginPage returnTo={pathWithin(ORGANIZER_HOMES, firstValue((await searchParams).next))} />
  );
};

export default Page;
