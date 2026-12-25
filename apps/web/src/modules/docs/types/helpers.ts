import type { Operation } from '@/modules/docs/types/docs';

export interface Call extends Operation {
  method: string;
  path: string;
}

/** One line of a table of fields, with the fields inside it. */
export interface FieldLine {
  name: string;
  type: string;
  required: boolean;
  description?: string;
  inside: FieldLine[];
}
