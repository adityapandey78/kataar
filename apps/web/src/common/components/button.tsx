import Link from 'next/link';
import type { ComponentProps } from 'react';

type Tone = 'rani' | 'plain' | 'quiet' | 'danger';
interface Look {
  tone?: Tone;
  size?: 'small';
}

export const Button = ({
  tone = 'plain',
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
  tone = 'plain',
  size,
  className = '',
  ...rest
}: ComponentProps<typeof Link> & Look) => {
  return <Link {...rest} data-tone={tone} data-size={size} className={`btn ${className}`} />;
};
