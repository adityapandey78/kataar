import type { Metadata } from 'next';
import { CheckoutPage } from '@/modules/checkout/pages/checkout-page';
import { fetchStore } from '@/modules/store/services/fetch-store';

export const metadata: Metadata = { title: 'Checkout' };

export default async function Page({ params }: { params: Promise<{ store: string; holdId: string }> }) {
  const { store, holdId } = await params;
  const { name, slug } = await fetchStore(store);
  return <CheckoutPage storeName={name} storeSlug={slug} holdId={holdId} />;
}
