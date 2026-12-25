import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Shell } from '@/common/components/shell';
import { fetchStore } from '@/modules/store/services/fetch-store';

interface Props {
  children: ReactNode;
  params: Promise<{ store: string }>;
}

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => {
  // The page answers for a store that is not there, and gives the tab its title
  const store = await fetchStore((await params).store).catch(() => null);
  if (!store) {
    return {};
  }
  const { name } = store;
  return { title: { default: name, template: `%s | ${name}` }, description: `Tickets for ${name}` };
};

const StoreLayout = async ({ children, params }: Props) => {
  const { name, slug } = await fetchStore((await params).store);
  return <Shell store={{ name, slug }}>{children}</Shell>;
};

export default StoreLayout;
