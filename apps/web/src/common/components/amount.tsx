import { formatMoney } from '@/common/helpers/format';

/** Width of the display face's figures, in ems. A little generous, so nothing touches the edge. */
const FIGURE_WIDTH = 0.45;

/** It shrinks to its column, because lakhs and crores must still fit on one line. */
export const Amount = ({
  minor,
  currency,
  max,
}: {
  minor: number;
  currency: string;
  /** In rem. */
  max: number;
}) => {
  const text = formatMoney(minor, currency);
  const fittingSize = (100 / (text.length * FIGURE_WIDTH)).toFixed(1);
  return (
    <span className="@container block">
      <span
        className="display figures block whitespace-nowrap"
        style={{ fontSize: `min(${max}rem, ${fittingSize}cqw)` }}
      >
        {text}
      </span>
    </span>
  );
};
