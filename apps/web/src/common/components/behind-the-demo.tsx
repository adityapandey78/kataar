import { TextLink } from '@/common/components/text-link';
import { SOURCE_CODE_URL, STORY_URL } from '@/common/constants/site';

/** For whoever came to the end of a path, and may want to know what is behind it. */
export const BehindTheDemo = () =>
  // Not `IS_DEMO`: only this way no other build has the words
  process.env.DEMO === '1' ? (
    <section aria-label="Behind the demo" className="mt-14 max-w-xl border-l-4 border-alert pl-5">
      <p className="text-[1.0625rem] leading-snug">
        That was the front. Behind it, 20,000 test buyers fought for 500 seats, and exactly 500 were
        sold. Built and tested, not in production yet.
      </p>
      <p className="mt-3 flex flex-wrap gap-x-6">
        <TextLink href={STORY_URL}>Read how, in 15 minutes</TextLink>
        <TextLink href={SOURCE_CODE_URL}>See the code</TextLink>
      </p>
    </section>
  ) : null;
