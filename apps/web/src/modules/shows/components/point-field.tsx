'use client';
import { useState } from 'react';
import { Field } from '@/common/components/field';
import { Pin } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { formatPoint } from '@/modules/shows/helpers/place-form';
import type { PointFieldProps } from '@/modules/shows/types/components';

/** About a metre. A phone does not know it better than that. */
const DIGITS = 5;
const LOCATE_TIMEOUT_MS = 15_000;

export const PointField = ({ label, placeName, value, hint, error, onChange }: PointFieldProps) => {
  const [isLocating, setIsLocating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const fillInMyPlace = () => {
    setIsLocating(true);
    setProblem(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude, longitude } }) => {
        onChange(
          formatPoint({
            latitude: Number(latitude.toFixed(DIGITS)),
            longitude: Number(longitude.toFixed(DIGITS)),
          }),
        );
        setIsLocating(false);
      },
      ({ code, PERMISSION_DENIED }) => {
        setProblem(
          code === PERMISSION_DENIED
            ? 'This device does not tell us where it is. Allow it for this page, or paste the two numbers.'
            : 'We could not find out where you are. Paste the two numbers instead.',
        );
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: LOCATE_TIMEOUT_MS },
    );
  };
  return (
    <div>
      <Field
        label={label}
        value={value}
        autoComplete="off"
        placeholder="12.97883, 77.59962"
        hint={hint}
        error={error ?? problem}
        onChange={(event) => {
          setProblem(null);
          onChange(event.target.value);
        }}
      />
      <TextButton
        busy={isLocating}
        aria-label={`Use where I am now for ${placeName}`}
        onClick={fillInMyPlace}
      >
        <Pin />
        Use where I am now
      </TextButton>
    </div>
  );
};
