import type { Errors } from '@/modules/shows/types/helpers';

export const hasNoErrors = (errors: Errors) => Object.keys(errors).length === 0;

export const filterErrors = (errors: Errors, isShown: (field: string) => boolean): Errors =>
  Object.fromEntries(Object.entries(errors).filter(([field]) => isShown(field)));

/** The errors below `prefix`, by what stands after it: 'batch:a:0.price' becomes '0.price'. */
export const errorsWithPrefix = (errors: Errors, prefix: string): Errors =>
  Object.fromEntries(
    Object.entries(errors).flatMap(([field, text]) =>
      field.startsWith(prefix) ? [[field.slice(prefix.length), text]] : [],
    ),
  );
