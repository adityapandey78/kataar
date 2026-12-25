import { addressLine, type EventDetails, type Json, VISIT_KIND, visitKindOf } from '@kataar/shared';
import { MapsLink } from '@/common/components/maps-link';
import { ageInWords } from '@/common/helpers/age';
import { languagesInWords } from '@/common/helpers/languages';
import { About } from '@/modules/event/components/about';
import { Fact } from '@/modules/event/components/fact';
import { VisitFacts } from '@/modules/event/components/visit-facts';
import { gatesOf } from '@/modules/event/helpers/know';

/** What somebody would be sorry to learn only at the gate. */
export const GoodToKnow = ({ event }: { event: Json<EventDetails> }) => {
  const { minAge, languages, terms, venue } = event;
  const gates = gatesOf(event);
  // Where they meet is the first question about an outing, and the last about a concert
  const takesPart = visitKindOf(event) === VISIT_KIND.TAKE_PART;
  const place = (
    <Fact term={takesPart ? 'Meet at' : 'Getting there'}>
      <p className="font-bold">{venue.name}</p>
      <p className="break-words text-mute">{addressLine(venue)}</p>
      <MapsLink place={venue} of={venue.name} />
    </Fact>
  );
  return (
    <>
      <section aria-labelledby="good-to-know" className="mt-14 max-w-[40rem]">
        <h2 id="good-to-know" className="text-2xl font-bold tracking-[-0.02em]">
          Good to know
        </h2>
        <dl className="mt-3 divide-y divide-line border-y border-line">
          {takesPart && place}
          <VisitFacts event={event} />
          <Fact term={takesPart ? 'Youngest age' : 'Age'}>{ageInWords(minAge)}</Fact>
          {languages.length > 0 && <Fact term="Language">{languagesInWords(languages)}</Fact>}
          {!takesPart && place}
          {gates.length > 0 && (
            <Fact term="Gates">
              <ul className="grid gap-4">
                {gates.map((gate) => (
                  <li key={gate.id}>
                    <p className="font-bold break-words">{gate.name}</p>
                    {(gate.lets || gate.note) && (
                      <p className="break-words text-mute">
                        {[gate.lets, gate.note].filter(Boolean).join('. ')}
                      </p>
                    )}
                    {gate.coordinates && (
                      <MapsLink
                        place={{ ...venue, coordinates: gate.coordinates }}
                        of={gate.name}
                      />
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-mute">Your ticket names your gate.</p>
            </Fact>
          )}
        </dl>
      </section>
      {terms && <About title="Terms" text={terms} />}
    </>
  );
};
