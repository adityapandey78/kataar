import type { Metadata } from 'next';
import { ResetPasswordPage } from '@/modules/auth/pages/reset-password-page';

export const metadata: Metadata = { title: 'Choose a new password' };

const Page = () => {
  return <ResetPasswordPage />;
};

export default Page;
