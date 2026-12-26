import { Field } from '@/common/components/field';
import { buyerPriceText } from '@/modules/shows/helpers/price';
import type { PriceFieldProps } from '@/modules/shows/types/components';

/** In rupees, as the organizer types it. The hint says what buyers pay. */
export const PriceField = ({ label = 'Price', value, onChange, ...rest }: PriceFieldProps) => (
  <Field
    label={label}
    before="₹"
    value={value}
    hint={buyerPriceText(value)}
    inputMode="decimal"
    autoComplete="off"
    className="figures"
    onChange={(event) => onChange(event.target.value)}
    {...rest}
  />
);
