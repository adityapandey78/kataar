import type { Metadata } from 'next';
import { StorePage } from '@/modules/store/pages/store-page';
import { fetchStore } from '@/modules/store/services/fetch-store';

interface Props {
  params: Promise<{ store: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name, slug } = await fetchStore((await params).store);
  const url = `/${slug}`;
  return { alternates: { canonical: url }, openGraph: { title: name, description: `Tickets for ${name}`, url, siteName: 'Kataar', type: 'website' } };
}

export default async function Page({ params }: Props) {
  return <StorePage store={await fetchStore((await params).store)} />;
}
