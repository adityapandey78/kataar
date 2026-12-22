import type { Metadata } from 'next';
import { fetchStore } from '@/lib/store-pages';
import { CheckoutFlow } from './checkout-flow';

export const metadata: Metadata = { title: 'Checkout' };

export default async function CheckoutPage({ params }: { params: Promise<{ store: string; holdId: string }> }) {
  const { store, holdId } = await params;
  const { name, slug } = await fetchStore(store);
  return <CheckoutFlow storeName={name} storeSlug={slug} holdId={holdId} />;
}
