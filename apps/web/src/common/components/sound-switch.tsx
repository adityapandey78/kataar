'use client';
import { useId, useSyncExternalStore } from 'react';
import { SoundOff, SoundOn } from '@/common/components/icons';
import { Switch } from '@/common/components/switch';
import { subscribeToSound, setSound, soundIsOn } from '@/common/helpers/sound';

export const SoundSwitch = () => {
  const isOn = useSyncExternalStore(subscribeToSound, soundIsOn, () => false);
  const noteId = useId();
  return (
    <div>
      <div className="flex items-center gap-3 text-ink">
        {isOn ? <SoundOn /> : <SoundOff />}
        <Switch on={isOn} onChange={setSound} describedBy={noteId}>
          Sounds
        </Switch>
      </div>
      <p id={noteId} className="text-[0.9375rem] leading-snug text-mute">
        Soft clicks on this device. They may play even on silent.
      </p>
    </div>
  );
};
