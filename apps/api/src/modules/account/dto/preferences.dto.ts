import { IsIn, IsTimeZone, ValidateIf } from 'class-validator';
import { HOUR_CYCLES, type HourCycle, type Preferences, type Theme, THEMES } from '@kataar/shared';

export class PreferencesDto implements Preferences {
  @IsIn(THEMES)
  theme!: Theme;

  @IsIn(HOUR_CYCLES)
  hourCycle!: HourCycle;

  @ValidateIf((body: PreferencesDto) => body.timezone !== null)
  @IsTimeZone()
  timezone!: string | null;
}
