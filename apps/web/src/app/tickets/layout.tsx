import type { ReactNode } from 'react';
import { Shell } from '@/common/components/shell';

const Layout = ({ children }: { children: ReactNode }) => {
  return <Shell>{children}</Shell>;
};

export default Layout;
