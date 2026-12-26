import { LoadError } from '@/common/components/waiting';
import { formatList, capitalize } from '@/common/helpers/format';
import type { Block } from '@/modules/dashboard/types/hooks';

/** One message for everything that did not come: most often there is one reason for all of it. */
export const FailedBlocks = ({ blocks }: { blocks: Block<unknown>[] }) => {
  const [first] = blocks;
  if (!first) {
    return null;
  }
  const whatFailed = formatList([...new Set(blocks.map(({ what }) => what))]);
  return (
    <div className="mb-10">
      <LoadError onRetry={() => Promise.all(blocks.map(({ reload }) => reload()))}>
        {`${capitalize(whatFailed)} did not load. ${first.error}`}
      </LoadError>
    </div>
  );
};
