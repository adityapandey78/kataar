import type { Metadata } from 'next';
import { LandingPage } from '@/modules/landing/pages/landing-page';

export const metadata: Metadata = {
  title: { absolute: 'Kataar for organizers: sell out the big night' },
  description: 'Kataar sells tickets for events people queue for. Buyers pick the exact seat, and no seat is ever sold twice.',
};

export default function Page() {
  return <LandingPage />;
}
