import type { Metadata } from 'next';
import { ForgotPasswordPage } from '@/modules/auth/pages/forgot-password-page';

export const metadata: Metadata = { title: 'Forgot password' };

const Page = () => {
  return <ForgotPasswordPage />;
};

export default Page;
