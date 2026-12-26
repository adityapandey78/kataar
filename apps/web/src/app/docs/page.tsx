import type { Metadata } from 'next';
import { api, apiUrl } from '@/common/services/api';
import { DocsPage } from '@/modules/docs/pages/docs-page';
import type { ApiDocument } from '@/modules/docs/types/docs';

export const metadata: Metadata = {
  title: 'API',
  description: 'Sell tickets with Kataar from your own software: every call, errors, and webhooks.',
};

const Page = async () => {
  return <DocsPage document={await api.get<ApiDocument>('/v1/openapi.json')} apiUrl={apiUrl} />;
};

export default Page;
