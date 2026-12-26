import type { ComponentProps } from 'react';
import { Field } from '@/common/components/field';

/** So that the browser offers the addresses it knows. */
export const EmailField = (props: Partial<ComponentProps<typeof Field>>) => (
  <Field
    label="Email"
    name="email"
    type="email"
    required
    autoComplete="username"
    inputMode="email"
    autoCapitalize="none"
    spellCheck={false}
    {...props}
  />
);
