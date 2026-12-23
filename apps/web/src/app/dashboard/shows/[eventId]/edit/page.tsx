import type { Metadata } from 'next';
import { EditPage } from '@/modules/shows/pages/edit-page';

export const metadata: Metadata = { title: 'Change event' };

export default async function Page({ params }: { params: Promise<{ eventId: string }> }) {
  return <EditPage eventId={(await params).eventId} />;
}
