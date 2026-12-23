import type { Metadata } from 'next';
import { WelcomePage } from '@/modules/auth/pages/welcome-page';

export const metadata: Metadata = { title: 'Name your store' };

export default function Page() {
  return <WelcomePage />;
}
