import { TextLink } from '@/common/components/text-link';
import { ROUTE } from '@/common/constants/routes';

/** What every list can promise, and where its rules stand. */
export const ListFoot = () => (
  <footer className="mt-20 grid max-w-2xl gap-3 border-t border-line pt-7 text-mute lg:mt-28">
    <p>
      Every event here sells its tickets on Kataar. So the price is the real one, and &quot;Few
      left&quot; is a count and not a push.
    </p>
    <p>
      <TextLink href={ROUTE.HOW_EXPLORE_WORKS}>How we order events</TextLink>
    </p>
  </footer>
);
