import type { Metadata } from 'next';
import { BoxOfficePage } from '@/modules/event/pages/box-office-page';

export const metadata: Metadata = { title: 'Box office' };

export default function Page() {
  return <BoxOfficePage />;
}
