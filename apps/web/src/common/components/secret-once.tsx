'use client';
import { useEffect, useRef } from 'react';
import { CopyButton } from '@/common/components/copy-button';
import { TextButton } from '@/common/components/text-button';

/** A secret that is shown now and never again. It stays until someone says it is saved. */
export const SecretOnce = ({
  secret,
  name,
  children,
  onSaved,
}: {
  secret: string;
  name: string;
  children: string;
  onSaved(): void;
}) => {
  const box = useRef<HTMLFieldSetElement>(null);
  useEffect(() => box.current?.focus(), []);
  return (
    <fieldset
      ref={box}
      tabIndex={-1}
      aria-label={name}
      className="mb-5 min-w-0 border-l-4 border-ink py-1 pl-4 outline-none"
    >
      <p className="font-medium">{children}</p>
      <code className="my-3 block rounded bg-lifted px-4 py-3 font-mono text-[1.0625rem] break-all select-all">
        {secret}
      </code>
      <div className="flex flex-wrap items-center gap-x-6">
        <CopyButton value={secret} label={`Copy: ${name}`} />
        <TextButton onClick={onSaved}>I have saved it</TextButton>
      </div>
    </fieldset>
  );
};
