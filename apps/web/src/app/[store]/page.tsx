import { StoreScreen } from '@/components/screens/store-screen';
import { fetchStore } from '@/lib/store-pages';

export default async function StorePage({ params }: { params: Promise<{ store: string }> }) {
  return <StoreScreen store={await fetchStore((await params).store)} />;
}
