import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DashboardLayout } from '@/modules/dashboard/pages/dashboard-layout';

export const metadata: Metadata = { title: 'Dashboard', robots: { index: false } };

const Layout = ({ children }: { children: ReactNode }) => {
  return <DashboardLayout>{children}</DashboardLayout>;
};

export default Layout;
