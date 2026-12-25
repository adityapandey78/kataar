'use client';
import { useState } from 'react';
import { type HourCycle, HOUR_CYCLES, type Theme, THEMES } from '@kataar/shared';
import { Select } from '@/common/components/controls';
import { Panel } from '@/common/components/panel';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { SettingsForm } from '@/modules/settings/components/settings-form';
import { saved } from '@/modules/settings/helpers/says';
import { savePreferences } from '@/modules/settings/services/settings-api';

const THEME_NAMES: Record<Theme, string> = {
  light: 'Light',
  dark: 'Dark',
  system: 'Same as this device',
};
const CLOCK_NAMES: Record<HourCycle, string> = { h12: '7:30 pm', h23: '19:30' };

const THEME_OPTIONS = THEMES.map((value) => ({ value, label: THEME_NAMES[value] }));
const CLOCK_OPTIONS = HOUR_CYCLES.map((value) => ({ value, label: CLOCK_NAMES[value] }));
const ZONE_OPTIONS = [
  { value: '', label: 'Same as this device' },
  ...Intl.supportedValuesOf('timeZone').map((zone) => ({
    value: zone,
    label: zone.replaceAll('_', ' '),
  })),
];

export const PreferencesPage = () => {
  const { account, reload } = useAccount();
  const [now] = useState(() => new Date().toISOString());
  const [chosen, setChosen] = useState(account.preferences);
  const { theme, hourCycle, timezone } = chosen;
  const save = () => savePreferences({ theme, hourCycle, timezone }).then(reload);
  return (
    <Panel title="How it looks to you">
      <SettingsForm button="Save" says={saved('your preferences')} onSave={save}>
        <Select
          label="Theme"
          value={theme}
          options={THEME_OPTIONS}
          onChange={(value) => setChosen({ theme: value as Theme, hourCycle, timezone })}
        />
        <Select
          label="Clock"
          value={hourCycle}
          options={CLOCK_OPTIONS}
          onChange={(value) => setChosen({ theme, hourCycle: value as HourCycle, timezone })}
        />
        <Select
          label="Timezone"
          value={timezone ?? ''}
          options={ZONE_OPTIONS}
          onChange={(value) => setChosen({ theme, hourCycle, timezone: value || null })}
          hint={`It is ${formatWhen(now, account.preferences)} for you. Event times always use the venue's timezone.`}
        />
      </SettingsForm>
    </Panel>
  );
};
