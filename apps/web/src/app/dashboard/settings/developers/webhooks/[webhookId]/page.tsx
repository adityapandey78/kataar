import type { Metadata } from 'next';
import { WebhookPage } from '@/modules/settings/pages/webhook-page';

export const metadata: Metadata = { title: 'Webhook' };

const Page = async ({ params }: { params: Promise<{ webhookId: string }> }) => {
  return <WebhookPage id={(await params).webhookId} />;
};

export default Page;
