import type { Metadata } from 'next';
import { LandingPage } from '@/modules/landing/pages/landing-page';

export const metadata: Metadata = {
  title: { absolute: 'Kataar for organizers: sell out the big night' },
  description:
    'Kataar sells tickets for events that fill up fast. Buyers pick their own seat where there are seats, and no place is ever sold twice.',
};

const Page = () => {
  return <LandingPage />;
};

export default Page;
