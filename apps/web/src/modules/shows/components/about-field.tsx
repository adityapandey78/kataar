import { MAX_EVENT_DESCRIPTION } from '@kataar/shared';
import { TextArea } from '@/common/components/field';
import type { AboutFieldProps } from '@/modules/shows/types/components';

/** What buyers read about an event, with how much room is left. */
export const AboutField = ({ value, error, onChange, onBlur }: AboutFieldProps) => {
  return (
    <TextArea
      label="About, optional"
      rows={5}
      value={value}
      error={error}
      hint={
        <span className="flex justify-between gap-4">
          <span>Plain text. What happens, who it is for, how long it lasts.</span>
          <span className="figures shrink-0">
            {value.length} / {MAX_EVENT_DESCRIPTION}
          </span>
        </span>
      }
      onChange={(event) => onChange(event.target.value)}
      onBlur={onBlur}
    />
  );
};
