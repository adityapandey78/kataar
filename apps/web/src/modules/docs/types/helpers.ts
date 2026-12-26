import type { Operation } from '@/modules/docs/types/docs';

export interface ApiCall extends Operation {
  method: string;
  path: string;
}

export interface FieldInfo {
  name: string;
  type: string;
  required: boolean;
  description?: string;
  nestedFields: FieldInfo[];
}
