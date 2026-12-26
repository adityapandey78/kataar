import { AboutPanel } from '@/modules/shows/components/about-panel';
import { PeoplePanel } from '@/modules/shows/components/people-panel';
import { PosterPanel } from '@/modules/shows/components/poster-panel';
import { RulesPanel } from '@/modules/shows/components/rules-panel';
import { ShowVideos } from '@/modules/shows/components/show-videos';
import { TypePanel } from '@/modules/shows/components/type-panel';
import { VisitPanel } from '@/modules/shows/components/visit-panel';
import { useShowStatus } from '@/modules/shows/hooks/use-show-data';
import {
  changeDescription,
  changePeople,
  changePoster,
  changeRules,
  changeType,
  changeVisit,
} from '@/modules/shows/services/shows-api';
import type { ShowDetailPanelsProps } from '@/modules/shows/types/components';
import type { WhichDates } from '@/modules/shows/types/services';

/** A draft has only its videos here: the rest is changed in its form. */
export const ShowDetailPanels = ({
  sales,
  data: { seriesScope, reloadAll },
  openRequestCounts,
}: ShowDetailPanelsProps) => {
  const { isDraft, hasEnded, canWrite, mayChange } = useShowStatus(sales);
  const { show } = sales;
  const { id, name } = show;
  const saveForDates = (change: (scope: WhichDates) => Promise<unknown>) =>
    seriesScope.ask(change).then(reloadAll);
  return (
    <>
      {!isDraft && (
        <>
          <PosterPanel
            event={show}
            mayChange={mayChange}
            openRequestCount={openRequestCounts.poster}
            onSave={(picture) =>
              saveForDates((scope) => changePoster(id, picture?.id ?? null, scope))
            }
          />
          <AboutPanel
            name={name}
            text={sales.description}
            mayChange={mayChange}
            openRequestCount={openRequestCounts.about}
            onSave={(description) =>
              saveForDates((scope) => changeDescription(id, description, scope))
            }
          />
          <PeoplePanel
            name={name}
            event={sales}
            mayChange={mayChange}
            onSave={(people, eventWhenOpened) =>
              seriesScope
                .ask((scope) => changePeople(id, eventWhenOpened, people, scope))
                .finally(reloadAll)
            }
          />
        </>
      )}
      {canWrite && (
        <ShowVideos
          show={show}
          performers={sales.performers}
          mayChange={mayChange}
          hasEnded={hasEnded}
          ask={seriesScope.ask}
        />
      )}
      {!isDraft && (
        <>
          <TypePanel
            name={name}
            event={sales}
            mayChange={mayChange}
            openRequestCount={openRequestCounts.type}
            onSave={(kind) => saveForDates((scope) => changeType(id, kind, scope))}
          />
          <VisitPanel
            name={name}
            event={sales}
            mayChange={mayChange}
            openRequestCount={(openRequestCounts.level ?? 0) + (openRequestCounts.weather ?? 0)}
            onSave={(visit) => saveForDates((scope) => changeVisit(id, visit, scope))}
          />
          <RulesPanel
            name={name}
            event={sales}
            mayChange={mayChange}
            openRequestCount={(openRequestCounts.age ?? 0) + (openRequestCounts.language ?? 0)}
            onSave={(rules) => saveForDates((scope) => changeRules(id, rules, scope))}
          />
        </>
      )}
    </>
  );
};
