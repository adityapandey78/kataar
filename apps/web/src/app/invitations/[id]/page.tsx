import type { Metadata } from 'next';
import { InvitationPage } from '@/modules/auth/pages/invitation-page';

export const metadata: Metadata = { title: 'Invitation' };

const Page = async ({ params }: { params: Promise<{ id: string }> }) => {
  return <InvitationPage invitationId={(await params).id} />;
};

export default Page;
