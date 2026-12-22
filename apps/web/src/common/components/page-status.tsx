import { Notice } from '@/common/components/notice';

/** Shown while a page's own data loads, or when it could not. */
export function PageStatus({ error }: { error: string | null }) {
  return (
    <div className="grid min-h-[70dvh] place-items-center px-6 pt-24">
      {error ? (
        <Notice error>{error}</Notice>
      ) : (
        <output>
          <span aria-hidden className="spinner" />
          <span className="sr-only">Loading</span>
        </output>
      )}
    </div>
  );
}
