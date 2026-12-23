import { Button } from '@/common/components/button';
import { Notice } from '@/common/components/notice';

/** The end of a list that goes on. */
export function MoreButton({ shown, busy, error, onMore }: { shown: boolean; busy: boolean; error: string | null; onMore(): unknown }) {
  if (!shown) return null;
  return (
    <div className="mt-7 grid justify-items-start gap-4">
      {error && <Notice tone="failed">{error}</Notice>}
      <Button tone="quiet" size="small" busy={busy} onClick={() => void onMore()}>
        Show more
      </Button>
    </div>
  );
}
