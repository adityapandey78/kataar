import type { Metadata } from 'next';
import { InvitationPage } from '@/modules/auth/pages/invitation-page';

export const metadata: Metadata = { title: 'Invitation' };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <InvitationPage invitationId={(await params).id} />;
}
