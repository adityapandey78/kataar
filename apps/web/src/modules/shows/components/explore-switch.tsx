import { useId } from 'react';
import { Switch } from '@/common/components/switch';

export const ExploreSwitch = ({ on, onChange }: { on: boolean; onChange(on: boolean): void }) => {
  const noteId = useId();
  return (
    <div>
      <Switch on={on} describedBy={noteId} onChange={onChange}>
        Show it on Explore
      </Switch>
      <p id={noteId} className="mt-1 max-w-xl leading-snug text-mute">
        {on
          ? 'People find it there who do not know you yet. We check each store once, within a working day. Until then your link sells.'
          : 'Only people with your link can see it. Good for private evenings and presales.'}
      </p>
    </div>
  );
};
