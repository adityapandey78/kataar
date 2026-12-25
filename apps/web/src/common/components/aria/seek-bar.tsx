'use client';
import { Slider, SliderThumb, SliderTrack } from 'react-aria-components/Slider';

interface Props {
  /** In seconds, both. */
  at: number;
  seconds: number;
  onSeek(at: number): void;
}

/** With the arrow keys second by second. */
export const SeekBar = ({ at, seconds, onSeek }: Props) => (
  <Slider
    aria-label="Position in the video"
    className="seek"
    value={Math.min(at, seconds)}
    maxValue={seconds}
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
