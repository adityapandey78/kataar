import { StorePage } from '@/modules/store/pages/store-page';
import { fetchStore } from '@/modules/store/services/fetch-store';

export default async function Page({ params }: { params: Promise<{ store: string }> }) {
  return <StorePage store={await fetchStore((await params).store)} />;
}
