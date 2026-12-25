'use client';
import { useState } from 'react';
import { Field } from '@/common/components/field';
import { Pin } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';
import { pointInWords } from '@/modules/shows/helpers/place-form';

interface Props {
  label: string;
  /** Whose point it is: "Gate 4". */
  of: string;
  value: string;
  hint?: string;
  error?: string;
  onChange(typed: string): void;
}

/** About a metre. A phone does not know it better than that. */
const DIGITS = 5;
const GIVE_UP_MS = 15_000;

/** Both numbers of a place in one field, pasted from Google Maps or taken from the phone at the place itself. */
export const PointField = ({ label, of, value, hint, error, onChange }: Props) => {
  const [looking, setLooking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const takeHere = () => {
    setLooking(true);
    setProblem(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude, longitude } }) => {
        onChange(
          pointInWords({
            latitude: Number(latitude.toFixed(DIGITS)),
            longitude: Number(longitude.toFixed(DIGITS)),
          }),
        );
        setLooking(false);
      },
      ({ code, PERMISSION_DENIED }) => {
        setProblem(
          code === PERMISSION_DENIED
            ? 'This device does not tell us where it is. Allow it for this page, or paste the two numbers.'
            : 'We could not find out where you are. Paste the two numbers instead.',
        );
        setLooking(false);
      },
      { enableHighAccuracy: true, timeout: GIVE_UP_MS },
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
      <TextButton busy={looking} aria-label={`Use where I am now for ${of}`} onClick={takeHere}>
        <Pin />
        Use where I am now
      </TextButton>
    </div>
  );
};
