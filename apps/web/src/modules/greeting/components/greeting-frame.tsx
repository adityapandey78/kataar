import type { ReactNode } from 'react';
import { useHeadingFocus } from '@/common/hooks/use-heading-focus';

/** `title` is null while nobody knows what the page is about. */
export const GreetingFrame = ({
  title,
  children,
}: {
  title: string | null;
  children: ReactNode;
}) => {
  const headingRef = useHeadingFocus(title, { skipFirst: true });
  if (title === null) {
    return children;
  }
  return (
    <div className="mx-auto w-full max-w-[42rem] px-5 pt-28 lg:pt-36">
      <h1
        ref={headingRef}
        tabIndex={-1}
        className="display mb-7 text-[clamp(2.75rem,10vw,4.5rem)] break-words outline-none"
      >
        {title}
      </h1>
      {children}
    </div>
  );
};
