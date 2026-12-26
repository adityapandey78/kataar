import Link from 'next/link';
import type { ComponentProps } from 'react';
import { BUTTON_TONE } from '@/common/constants/looks';
import type { ButtonLook } from '@/common/types/components';

export const Button = ({
  tone = BUTTON_TONE.PLAIN,
  size,
  busy = false,
  disabled,
  className = '',
  children,
  ...rest
}: ComponentProps<'button'> & ButtonLook & { busy?: boolean }) => {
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
}: ComponentProps<typeof Link> & ButtonLook) => {
  return <Link {...rest} data-tone={tone} data-size={size} className={`btn ${className}`} />;
};
