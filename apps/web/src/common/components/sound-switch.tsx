'use client';
import { useId, useSyncExternalStore } from 'react';
import { SoundOff, SoundOn } from '@/common/components/icons';
import { Switch } from '@/common/components/switch';
import { onSoundChange, setSound, soundIsOn } from '@/common/helpers/sound';

/** It answers with a sound, so nothing else has to say that they are on. */
export const SoundSwitch = () => {
  const on = useSyncExternalStore(onSoundChange, soundIsOn, () => false);
  const note = useId();
  return (
    <div>
      <div className="flex items-center gap-3 text-ink">
        {on ? <SoundOn /> : <SoundOff />}
        <Switch on={on} onChange={setSound} describedBy={note}>
          Sounds
        </Switch>
      </div>
      <p id={note} className="text-[0.9375rem] leading-snug text-mute">
        Soft clicks on this device. They may play even on silent.
      </p>
    </div>
  );
};
