import type { Metadata } from 'next';
import { ResetPasswordPage } from '@/modules/auth/pages/reset-password-page';

export const metadata: Metadata = { title: 'Choose a new password' };

export default function Page() {
  return <ResetPasswordPage />;
}
