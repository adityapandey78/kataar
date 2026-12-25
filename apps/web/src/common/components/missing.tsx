import { Empty } from '@/common/components/empty';
import { ActionLink } from '@/common/components/text-button';

interface Props {
  /** What the address asked for: "event". */
  what: string;
  as?: 'h1' | 'h2';
  /** The list it would have been in. */
  href: string;
  children: string;
}

/** For an address that leads to nothing this organization has. */
export const Missing = ({ what, as = 'h1', href, children }: Props) => (
  <Empty
    as={as}
    size={as === 'h1' ? 'part' : 'row'}
    line="gap"
    title={`We could not find this ${what}`}
    action={<ActionLink href={href}>{children}</ActionLink>}
  >
    It may belong to another organization of yours, or the link is not complete.
  </Empty>
);
