import type { Metadata } from 'next';
import { api, apiUrl } from '@/common/services/api';
import { DocsPage } from '@/modules/docs/pages/docs-page';
import type { ApiDocument } from '@/modules/docs/types';

export const metadata: Metadata = { title: 'API', description: 'Sell tickets with Kataar from your own software: every call, errors, and webhooks.' };

export default async function Page() {
  return <DocsPage document={await api<ApiDocument>('GET', '/v1/openapi.json')} apiUrl={apiUrl} />;
}
