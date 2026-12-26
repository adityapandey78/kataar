import Link from 'next/link';
import { Button } from '@/common/components/button';
import { TextLink } from '@/common/components/text-link';
import type { ContinueLink, SideChoiceProps } from '@/modules/landing/types/pages';

/** Its button reaches over all of it, so that the whole side is one target. */
export const SideChoice = ({
  side,
  title,
  text,
  art,
  ownLink,
  isSignedIn,
  demo,
}: SideChoiceProps) => {
  const titleId = `first-${side}`;
  return (
    <section aria-labelledby={titleId} className="first-choice" data-side={side}>
      <div aria-hidden className="first-art">
        {art}
      </div>
      <div className="first-words">
        <h2 id={titleId} className="display text-[2.125rem] lg:text-[clamp(3rem,4.6vw,4.75rem)]">
          {title}
        </h2>
        <p className="first-text">{text}</p>
      </div>
      <div className="first-ways">
        {demo ? (
          <DemoWays demo={demo} ownLink={ownLink} isSignedIn={isSignedIn} />
        ) : (
          <ContinueButton link={ownLink} />
        )}
      </div>
    </section>
  );
};

const ContinueButton = ({ link: { href, label } }: { link: ContinueLink }) => (
  <Link href={href} className="btn first-go">
    <span className="truncate py-1">{label}</span>
  </Link>
);

const DemoWays = ({
  demo,
  ownLink,
  isSignedIn,
}: Pick<SideChoiceProps, 'ownLink' | 'isSignedIn'> & {
  demo: NonNullable<SideChoiceProps['demo']>;
}) => (
  <>
    {demo.isMe ? (
      <ContinueButton link={demo} />
    ) : (
      <Button
        className="first-go"
        busy={demo.isBusy}
        disabled={demo.isDisabled}
        onClick={demo.onEnter}
      >
        {demo.label}
      </Button>
    )}
    {demo.error && (
      <p role="alert" className="mt-3 font-bold">
        {demo.error}
      </p>
    )}
    <p className="mt-3 text-[0.9375rem] leading-snug">{demo.note}</p>
    {demo.isMe ? (
      // Keeps the two titles on one line where they stand side by side
      <div className="h-9 max-lg:hidden" />
    ) : (
      <TextLink
        href={ownLink.href}
        className="relative z-10 -mb-2 inline-flex min-h-11 max-w-full items-center"
      >
        <span className="truncate">{isSignedIn ? ownLink.label : 'Use my own email'}</span>
      </TextLink>
    )}
  </>
);
