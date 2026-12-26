import type { Metadata } from 'next';
import { apiUrl } from '@/common/services/api';
import { getForVisitor } from '@/common/services/visitor';
import { DocsPage } from '@/modules/docs/pages/docs-page';
import type { ApiDocument } from '@/modules/docs/types/docs';

export const metadata: Metadata = {
  title: 'API',
  description: 'Sell tickets with Kataar from your own software: every call, errors, and webhooks.',
};

const Page = async () => {
  const document = await getForVisitor<ApiDocument>('/v1/openapi.json');
  return <DocsPage document={document} apiUrl={apiUrl} />;
};

export default Page;
