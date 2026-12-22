import { fetchPublic } from '@/common/services/fetch-public';
import type { Store } from '../types';

export const fetchStore = (slug: string) => fetchPublic(`/v1/store/${encodeURIComponent(slug)}`) as Promise<Store>;
