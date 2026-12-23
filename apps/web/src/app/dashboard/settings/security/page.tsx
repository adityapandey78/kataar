import type { Metadata } from 'next';
import { SecurityPage } from '@/modules/settings/pages/security-page';

export const metadata: Metadata = { title: 'Security' };

export default function Page() {
  return <SecurityPage />;
}
