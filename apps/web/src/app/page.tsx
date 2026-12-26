import type { Metadata } from 'next';
import { FirstPage } from '@/modules/landing/pages/first-page';
import type { DemoPeople } from '@/modules/landing/types/landing';

export const metadata: Metadata = {
  title: { absolute: 'Kataar: find an event, or sell tickets for yours' },
  description:
    'Find something to go to and keep every ticket in one place, or create events and watch the seats sell.',
};

/** Set by `pnpm demo` and nowhere else, so nowhere else has the buttons that use it. */
const readDemoPeople = (): DemoPeople | null => {
  if (process.env.NODE_ENV === 'production') {
    return null;
  }
  const buyer = process.env.NEXT_PUBLIC_DEMO_BUYER_EMAIL;
  const organizer = process.env.NEXT_PUBLIC_DEMO_ORGANIZER_EMAIL;
  const password = process.env.NEXT_PUBLIC_DEMO_PASSWORD;
  return buyer && organizer && password ? { buyer, organizer, password } : null;
};

const Page = () => {
  return <FirstPage demo={readDemoPeople()} />;
};

export default Page;
