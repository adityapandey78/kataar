import type { Metadata } from 'next';
import { ButtonLink } from '@/common/components/button';

export const metadata: Metadata = { title: 'Not found' };

export default function NotFound() {
  return (
    <main className="mx-auto max-w-[84rem] px-5 pt-32 lg:px-10">
      <h1 className="display text-[clamp(3.75rem,10vw,9rem)]">Nothing here</h1>
      <p className="mt-6 mb-8 max-w-lg text-lg text-mute">This store or event does not exist, or is not public yet. Check the link you were given.</p>
      <ButtonLink href="/">Go to Kataar</ButtonLink>
    </main>
  );
}
