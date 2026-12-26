import { Injectable } from '@nestjs/common';
import { cityNamed, type DiscoveryCounts, EVENT_CATEGORY } from '@kataar/shared';
import { TenantDb } from '@/common/db/tenant-db.service.js';
import { toDiscoveryCounts } from '@/modules/discover/domain/filter-counts.js';
import type { DiscoverQueryDto } from '@/modules/discover/dto/discover-query.dto.js';
import {
  countByMonth,
  countChoices,
  findCityName,
} from '@/modules/discover/repositories/filter-counts.js';
import type { SearchConditions } from '@/modules/discover/types/services.js';

/** How many events each choice of the filters beside a list would find. */
@Injectable()
export class FilterCountsService {
  constructor(private readonly tenantDb: TenantDb) {}

  count(
    { category, city }: DiscoverQueryDto,
    conditions: SearchConditions,
    now: Date,
  ): Promise<DiscoveryCounts> {
    return this.tenantDb.asPublic(async (tx) => {
      const counts = toDiscoveryCounts(await countChoices(tx, conditions, now), category);
      // A place that only its organizers know, where nothing matches the rest. Whoever asks can then name it without repeating what an address says
      if (city !== undefined && !isNamed(city, counts.cities)) {
        const name = await findCityName(tx, conditions.filters.inCity, now);
        if (name !== null) {
          counts.cities.push({ name, events: 0 });
        }
      }
      if (category === EVENT_CATEGORY.FESTIVAL) {
        counts.months = await countByMonth(tx, { ...conditions, inPeriod: undefined }, now);
      }
      return counts;
    });
  }
}

const isNamed = (city: string, counted: DiscoveryCounts['cities']): boolean =>
  cityNamed(city) !== null || counted.some(({ name }) => name.toLowerCase() === city.toLowerCase());
