import type { Metadata } from 'next';
import { returnPath } from '@/lib/sign-in-path';
import { fetchStore } from '@/lib/store-pages';
import { SignIn } from './sign-in';

export const metadata: Metadata = { title: 'Sign in' };

interface Props {
  params: Promise<{ store: string }>;
  searchParams: Promise<{ next?: string | string[] }>;
}

export default async function SignInPage({ params, searchParams }: Props) {
  const { name, slug } = await fetchStore((await params).store);
  const { next } = await searchParams;
  return <SignIn storeName={name} returnTo={returnPath(slug, typeof next === 'string' ? next : null)} />;
}
