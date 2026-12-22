import type { Metadata } from 'next';
import { LandingPage } from '@/modules/landing/pages/landing-page';

export const metadata: Metadata = {
  title: { absolute: 'Kataar: sell out the big night' },
  description: 'Kataar sells tickets for shows people queue for. Buyers pick the exact seat, and no seat is ever sold twice.',
};

export default function Page() {
  return <LandingPage demoStore={process.env.NEXT_PUBLIC_DEMO_STORE} />;
}
