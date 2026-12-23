import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Shell } from '@/common/components/shell';
import { fetchStore } from '@/modules/store/services/fetch-store';

interface Props {
  children: ReactNode;
  params: Promise<{ store: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  // The layout itself answers for a store that is not there. Failing here too would leave the tab without any title.
  const store = await fetchStore((await params).store).catch(() => null);
  if (!store) return {};
  const { name } = store;
  return { title: { default: name, template: `%s | ${name}` }, description: `Tickets for ${name}` };
}

export default async function StoreLayout({ children, params }: Props) {
  const { name, slug } = await fetchStore((await params).store);
  return <Shell store={{ name, slug }}>{children}</Shell>;
}
