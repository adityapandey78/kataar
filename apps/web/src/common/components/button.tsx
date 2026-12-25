import Link from 'next/link';
import type { ComponentProps } from 'react';
import { BUTTON_SIZE, BUTTON_TONE, type ButtonTone } from '@/common/constants/looks';

type Tone = ButtonTone;
interface Look {
  tone?: Tone;
  size?: typeof BUTTON_SIZE.SMALL;
}

export const Button = ({
  tone = BUTTON_TONE.PLAIN,
  size,
  busy = false,
  disabled,
  className = '',
  children,
  ...rest
}: ComponentProps<'button'> & Look & { busy?: boolean }) => {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      data-tone={tone}
      data-size={size}
      className={`btn ${className}`}
    >
      {busy && <span className="spinner" aria-hidden />}
      {children}
    </button>
  );
};

export const ButtonLink = ({
  tone = BUTTON_TONE.PLAIN,
  size,
  className = '',
  ...rest
}: ComponentProps<typeof Link> & Look) => {
  return <Link {...rest} data-tone={tone} data-size={size} className={`btn ${className}`} />;
};
