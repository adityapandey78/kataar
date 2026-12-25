import type { EventPeople, Json } from '@kataar/shared';
import { Open } from '@/common/components/icons';
import { Poster } from '@/common/components/poster';

/** A festival's bill is long, and the tickets come after it. */
const FIRST = 6;

/** Who is on stage, in the order of the bill. */
export const OnStage = ({ performers }: { performers: Json<EventPeople>['performers'] }) => {
  if (performers.length === 0) {
    return null;
  }
  const rest = performers.slice(FIRST);
  return (
    <section aria-labelledby="on-stage" className="mt-14 max-w-[40rem]">
      <h2 id="on-stage" className="text-2xl font-bold tracking-[-0.02em]">
        On stage
      </h2>
      <Bill performers={performers.slice(0, FIRST)} />
      {rest.length > 0 && (
        <details className="group mt-6">
          <summary className="btn w-full list-none" data-size="small">
            <span className="group-open:hidden">Show all {performers.length} names</span>
            <span className="hidden group-open:inline">Show fewer names</span>
          </summary>
          <Bill performers={rest} />
        </details>
      )}
    </section>
  );
};

const Bill = ({ performers }: { performers: Json<EventPeople>['performers'] }) => (
  <ul className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2">
    {performers.map(({ id, name, role, picture }) => (
      <li key={id} className="flex min-w-0 items-center gap-4">
        <Poster seed={id} picture={picture} className="aspect-[4/5] w-16 shrink-0" />
        <div className="min-w-0 leading-snug break-words">
          <p className="text-lg font-bold">{name}</p>
          {role && <p className="text-mute">{role}</p>}
        </div>
      </li>
    ))}
  </ul>
);

/** Who pays for it. Small, and after everything a buyer came for. */
export const SupportedBy = ({ sponsors }: { sponsors: Json<EventPeople>['sponsors'] }) => {
  if (sponsors.length === 0) {
    return null;
  }
  return (
    <section aria-labelledby="supported-by" className="mt-14 max-w-[40rem]">
      <h2 id="supported-by" className="font-semibold text-mute">
        Supported by
      </h2>
      <ul className="mt-3 flex flex-wrap gap-x-8 gap-y-3">
        {sponsors.map(({ id, name, role, picture, link }) => (
          <li key={id} className="flex min-w-0 items-start gap-3">
            {picture && (
              <Poster seed={id} picture={picture} className="aspect-[4/5] w-10 shrink-0" />
            )}
            <div className="min-w-0 text-[0.9375rem] leading-snug break-words">
              {link ? (
                <a
                  href={link}
                  target="_blank"
                  rel="sponsored noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4"
                >
                  <span className="min-w-0">
                    {name}
                    <span className="sr-only"> (new tab)</span>
                  </span>
                  <Open className="size-4 shrink-0" />
                </a>
              ) : (
                <p className="flex min-h-11 items-center font-semibold">{name}</p>
              )}
              {role && <p className="text-mute">{role}</p>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
