import type { Metadata } from 'next';
import { SellPage } from '@/modules/event/pages/sell-page';

export const metadata: Metadata = { title: 'Box office' };

const Page = async ({ params }: { params: Promise<{ eventId: string }> }) => {
  return <SellPage eventId={(await params).eventId} />;
};

export default Page;
