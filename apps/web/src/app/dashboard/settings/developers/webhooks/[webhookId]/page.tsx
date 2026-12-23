import type { Metadata } from 'next';
import { WebhookPage } from '@/modules/settings/pages/webhook-page';

export const metadata: Metadata = { title: 'Webhook' };

export default async function Page({ params }: { params: Promise<{ webhookId: string }> }) {
  return <WebhookPage id={(await params).webhookId} />;
}
