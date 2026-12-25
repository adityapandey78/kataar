import type { Metadata } from 'next';
import { Shell } from '@/common/components/shell';
import { GreetingPage } from '@/modules/greeting/pages/greeting-page';

/** Whoever has the address can use it, so it is told to nobody: no list has it, and no other site hears where a visitor came from. */
export const metadata: Metadata = {
  title: 'A greeting',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

const Page = async ({ params }: { params: Promise<{ token: string }> }) => {
  return (
    <Shell isSecret>
      <GreetingPage token={(await params).token} />
    </Shell>
  );
};

export default Page;
