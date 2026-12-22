import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { fetchStore } from '@/lib/store-pages';
import { StoreShell } from './store-shell';

interface Props {
  children: ReactNode;
  params: Promise<{ store: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name } = await fetchStore((await params).store);
  return { title: { default: name, template: `%s | ${name}` }, description: `Tickets for ${name}` };
}

export default async function StoreLayout({ children, params }: Props) {
  const { name, slug } = await fetchStore((await params).store);
  return (
    <StoreShell storeName={name} storeSlug={slug}>
      {children}
    </StoreShell>
  );
}
