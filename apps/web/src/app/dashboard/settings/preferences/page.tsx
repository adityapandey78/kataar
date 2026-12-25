import type { Metadata } from 'next';
import { PreferencesPage } from '@/modules/settings/pages/preferences-page';

export const metadata: Metadata = { title: 'Preferences' };

const Page = () => {
  return <PreferencesPage />;
};

export default Page;
