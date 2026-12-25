import type { OrganizerProfile } from '@kataar/shared';
import { TextLink } from '@/common/components/text-link';

interface Props {
  store: { name: string; slug: string };
  seller: OrganizerProfile | null;
}

/** Whom a buyer has a contract with, and how to reach them. */
export const Seller = ({ store, seller }: Props) => (
  <section aria-label="Who sells this" className="mt-14 border-t border-line pt-5 text-mute">
    <p>
      Sold by {store.name}. <TextLink href={`/${store.slug}`}>See everything they sell</TextLink>
    </p>
    {seller && (
      <address className="mt-3 text-[0.9375rem] leading-relaxed break-words whitespace-pre-line not-italic">
        {seller.legalName}
        <br />
        {seller.address}
        <br />
        <a href={`mailto:${seller.email}`} className="underline underline-offset-4">
          {seller.email}
        </a>
        {seller.phone && (
          <>
            {', '}
            <a
              href={`tel:${seller.phone.replaceAll(/[^+\d]/g, '')}`}
              className="underline underline-offset-4"
            >
              {seller.phone}
            </a>
          </>
        )}
        {seller.gstin && (
          <>
            <br />
            GSTIN {seller.gstin}
          </>
        )}
      </address>
    )}
  </section>
);
