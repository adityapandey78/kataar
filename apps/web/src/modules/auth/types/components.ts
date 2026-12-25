import type { ReactNode } from 'react';

export interface EntranceProps {
  /** Nothing while it is not known who came: then the loader stands alone. */
  title: string | null;
  /** How far along someone is, from 0 to 1: the line gets shorter as they go. */
  progress?: number;
  error?: string | null;
  children: ReactNode;
  footer?: ReactNode;
}
