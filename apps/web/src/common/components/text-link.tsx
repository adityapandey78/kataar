import Link from 'next/link';
import type { ComponentProps } from 'react';

export const TextLink = ({ className = '', ...rest }: ComponentProps<typeof Link>) => {
  return (
    <Link
      {...rest}
      className={`font-semibold text-ink underline decoration-2 underline-offset-4 ${className}`}
    />
  );
};
