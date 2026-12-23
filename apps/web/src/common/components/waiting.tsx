import { Notice } from '@/common/components/notice';
import { Queue } from '@/common/components/queue';
import { TextButton } from '@/common/components/text-button';

/** Part of a page that has not arrived yet, or did not. The rest of the page goes on without it. */
export function Waiting({ error, onRetry }: { error: string | null; onRetry(): unknown }) {
  if (error) return <LoadError onRetry={onRetry}>{error}</LoadError>;
  return (
    <output className="block py-6">
      <Queue total={40} left={0} className="max-w-md text-mute" />
      <span className="sr-only">Loading</span>
    </output>
  );
}

export function LoadError({ children, onRetry }: { children: string; onRetry(): unknown }) {
  return (
    <Notice error>
      {children}{' '}
      <TextButton className="ml-2 text-ink" onClick={() => void onRetry()}>
        Try again
      </TextButton>
    </Notice>
  );
}
