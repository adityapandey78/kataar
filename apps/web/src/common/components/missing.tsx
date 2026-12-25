import { Empty } from '@/common/components/empty';
import { ActionLink } from '@/common/components/text-button';
import { EMPTY_REASON, EMPTY_SIZE } from '@/common/constants/looks';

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
    size={as === 'h1' ? EMPTY_SIZE.PART : EMPTY_SIZE.ROW}
    line={EMPTY_REASON.NO_MATCH}
    title={`We could not find this ${what}`}
    action={<ActionLink href={href}>{children}</ActionLink>}
  >
    It may belong to another organization of yours, or the link is not complete.
  </Empty>
);
