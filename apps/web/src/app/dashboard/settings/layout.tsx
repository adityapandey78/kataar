import type { ReactNode } from 'react';
import { SettingsLayout } from '@/modules/settings/pages/settings-layout';

export default function Layout({ children }: { children: ReactNode }) {
  return <SettingsLayout>{children}</SettingsLayout>;
}
