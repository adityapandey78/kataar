import type { Metadata } from 'next';
import { ButtonLink } from '@/common/components/button';
import { Shell } from '@/common/components/shell';
import { ROUTE } from '@/common/constants/routes';

export const metadata: Metadata = { title: 'Not found' };

const NotFound = () => (
  <Shell>
    <div className="mx-auto max-w-[84rem] px-5 pt-32 lg:px-10">
      <h1 className="display text-[clamp(3.75rem,10vw,9rem)]">We could not find this page</h1>
      <p className="mt-6 mb-8 max-w-lg text-lg text-mute">
        The link may be old, or have a letter missing. If it was an event, it may not be public yet.
      </p>
      <ButtonLink href={ROUTE.EXPLORE}>Explore events</ButtonLink>
    </div>
  </Shell>
);

export default NotFound;
