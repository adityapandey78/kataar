import type { Metadata } from 'next';
import { pathWithin, firstValue } from '@/common/helpers/sign-in-path';
import { SignInPage } from '@/modules/auth/pages/sign-in-page';
import { fetchStore } from '@/modules/store/services/fetch-store';

export const metadata: Metadata = { title: 'Sign in' };

interface Props {
  params: Promise<{ store: string }>;
  searchParams: Promise<{ next?: string | string[] }>;
}

const Page = async ({ params, searchParams }: Props) => {
  const { name, slug } = await fetchStore((await params).store);
  const { next } = await searchParams;
  return <SignInPage storeName={name} returnTo={pathWithin([`/${slug}`], firstValue(next))} />;
};

export default Page;
