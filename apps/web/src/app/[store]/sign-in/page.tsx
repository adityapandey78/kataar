import type { Metadata } from 'next';
import { returnPath } from '@/common/helpers/sign-in-path';
import { SignInPage } from '@/modules/auth/pages/sign-in-page';
import { fetchStore } from '@/modules/store/services/fetch-store';

export const metadata: Metadata = { title: 'Sign in' };

interface Props {
  params: Promise<{ store: string }>;
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function Page({ params, searchParams }: Props) {
  const { name, slug } = await fetchStore((await params).store);
  const { next } = await searchParams;
  return <SignInPage storeName={name} returnTo={returnPath(slug, typeof next === 'string' ? next : null)} />;
}
