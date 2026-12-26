import type { ReactNode, Ref } from 'react';

/** With an `id` the address can lead to it, and it is a landmark of its own. */
export const PosterShelf = ({
  ref,
  id,
  title,
  className,
  gridClassName = 'lg:grid-cols-4',
  children,
}: {
  ref?: Ref<HTMLElement>;
  id?: string;
  title: string;
  className?: string;
  gridClassName?: string;
  children: ReactNode;
}) => {
  const titleId = id && `${id}-title`;
  return (
    <section ref={ref} id={id} aria-labelledby={titleId} className={className}>
      <h2 id={titleId} className="mb-5 text-2xl font-bold tracking-[-0.02em] lg:mb-8 lg:text-3xl">
        {title}
      </h2>
      <ul className={`grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:gap-x-7 ${gridClassName}`}>
        {children}
      </ul>
    </section>
  );
};
