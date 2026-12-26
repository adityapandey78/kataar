'use client';
import { Slider, SliderThumb, SliderTrack } from 'react-aria-components/Slider';
import type { SeekBarProps } from '@/common/types/components';

export const SeekBar = ({ position, durationSeconds, onSeek }: SeekBarProps) => (
  <Slider
    aria-label="Position in the video"
    className="seek"
    value={Math.min(position, durationSeconds)}
    maxValue={durationSeconds}
    formatOptions={{ style: 'unit', unit: 'second', unitDisplay: 'long' }}
    onChange={onSeek}
  >
    <SliderTrack className="seek-track">
      {({ state }) => (
        <>
          <div
            className="seek-share"
            style={{ transform: `scaleX(${state.getThumbPercent(0)})` }}
          />
          <SliderThumb className="seek-thumb" />
        </>
      )}
    </SliderTrack>
  </Slider>
);
