import { fetchPublic } from '@/common/services/fetch-public';
import type { Store } from '@/modules/store/types/store';

export const fetchStore = (slug: string) =>
  fetchPublic(`/v1/store/${encodeURIComponent(slug)}`) as Promise<Store>;
