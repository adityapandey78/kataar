import { TextLink } from '@/common/components/text-link';
import type { ShelfProps } from '@/modules/explore/types/components';

export const Shelf = ({ title, subtitle, href, linkText = 'See all', children }: ShelfProps) => (
  <section aria-label={title} className="mt-12 first:mt-8 lg:mt-20 lg:first:mt-12">
    <div className="mb-5 flex items-end justify-between gap-5 lg:mb-7">
      <div>
        <h2 className="text-2xl font-bold tracking-[-0.02em] lg:text-3xl">{title}</h2>
        <p className="mt-1 text-mute">{subtitle}</p>
      </div>
      <TextLink href={href} className="inline-flex min-h-11 shrink-0 items-center">
        {linkText}
        <span className="sr-only"> {title}</span>
      </TextLink>
    </div>
    {children}
  </section>
);
