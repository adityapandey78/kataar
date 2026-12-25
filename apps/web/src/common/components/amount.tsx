import { formatMoney } from '@/common/helpers/format';

/** Width of the display face's figures, in ems. A little generous, so nothing touches the edge. */
const GLYPH = 0.45;

/** Money set large. It shrinks to its column, because lakhs and crores must still fit on one line. */
export const Amount = ({
  minor,
  currency,
  max,
}: {
  minor: number;
  currency: string;
  max: number;
}) => {
  const text = formatMoney(minor, currency);
  return (
    <span className="@container block">
      <span
        className="display figures block whitespace-nowrap"
        style={{ fontSize: `min(${max}rem, ${(100 / (text.length * GLYPH)).toFixed(1)}cqw)` }}
      >
        {text}
      </span>
    </span>
  );
};
