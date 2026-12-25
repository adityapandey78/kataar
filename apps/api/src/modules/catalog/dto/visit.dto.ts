import { applyDecorators } from '@nestjs/common';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Length,
  ValidateIf,
} from 'class-validator';
import {
  type Level,
  LEVELS,
  MAX_OPENING_HOURS,
  MAX_THING,
  MAX_THINGS,
  type Setting,
  SETTINGS,
  type Visit,
  WEATHER_PLANS,
  type WeatherPlan,
} from '@kataar/shared';
import { Trim } from '@/common/validation/trim.js';

/** A few short things, each once. An empty list takes them away, and null is no list. */
const Things = () =>
  applyDecorators(
    ValidateIf((_, value) => value !== undefined),
    Transform(({ value }: { value: unknown }) =>
      Array.isArray(value)
        ? value.map((thing: unknown) => (typeof thing === 'string' ? thing.trim() : thing))
        : value,
    ),
    IsArray(),
    ArrayMaxSize(MAX_THINGS),
    ArrayUnique(),
    IsString({ each: true }),
    Length(1, MAX_THING, { each: true }),
  );

/** What somebody has to know who takes part or drops in. What is left out stays as it is, and null takes an answer back. */
export class VisitDto implements Partial<Visit> {
  /** Any word is taken for any type, because the type can change after it. Buyers read only one that fits (`levelOf`). */
  @IsOptional()
  @IsIn(LEVELS)
  level?: Level | null;

  @Things()
  included?: string[];

  @Things()
  notIncluded?: string[];

  /** What people should bring. */
  @Things()
  bring?: string[];

  @IsOptional()
  @IsIn(WEATHER_PLANS)
  weather?: WeatherPlan | null;

  /** In the organizer's own words, closed days too. */
  @IsOptional()
  @Trim()
  @IsString()
  @Length(1, MAX_OPENING_HOURS)
  openingHours?: string | null;

  @IsOptional()
  @IsIn(SETTINGS)
  setting?: Setting | null;

  /** Made for them, not only allowed. */
  @IsOptional()
  @IsBoolean()
  forChildren?: boolean | null;
}

/** What was said, by itself. */
export const definedVisitFields = ({
  level,
  included,
  notIncluded,
  bring,
  weather,
  openingHours,
  setting,
  forChildren,
}: VisitDto): Partial<Visit> =>
  Object.fromEntries(
    Object.entries({
      level,
      included,
      notIncluded,
      bring,
      weather,
      openingHours,
      setting,
      forChildren,
    }).filter(([, value]) => value !== undefined),
  );
