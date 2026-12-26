import { addressLine, type EventDetails, type Json, VISIT_KIND, visitKindOf } from '@kataar/shared';
import { MapsLink } from '@/common/components/maps-link';
import { ageInWords } from '@/common/helpers/age';
import { languagesInWords } from '@/common/helpers/languages';
import { About } from '@/modules/event/components/about';
import { Fact } from '@/modules/event/components/fact';
import { VisitFacts } from '@/modules/event/components/visit-facts';
import { describeGates } from '@/modules/event/helpers/good-to-know';

export const GoodToKnow = ({ event }: { event: Json<EventDetails> }) => {
  const { minAge, languages, terms, venue } = event;
  const isTakingPart = visitKindOf(event) === VISIT_KIND.TAKE_PART;
  const place = (
    <Fact term={isTakingPart ? 'Meet at' : 'Getting there'}>
      <p className="font-bold">{venue.name}</p>
      <p className="break-words text-mute">{addressLine(venue)}</p>
      <MapsLink place={venue} placeLabel={venue.name} />
    </Fact>
  );
  return (
    <>
      <section aria-labelledby="good-to-know" className="mt-14 max-w-[40rem]">
        <h2 id="good-to-know" className="text-2xl font-bold tracking-[-0.02em]">
          Good to know
        </h2>
        <dl className="mt-3 divide-y divide-line border-y border-line">
          {isTakingPart && place}
          <VisitFacts event={event} />
          <Fact term={isTakingPart ? 'Youngest age' : 'Age'}>{ageInWords(minAge)}</Fact>
          {languages.length > 0 && <Fact term="Language">{languagesInWords(languages)}</Fact>}
          {!isTakingPart && place}
          {venue.gates.length > 0 && <Gates event={event} />}
        </dl>
      </section>
      {terms && <About title="Terms" text={terms} />}
    </>
  );
};

const Gates = ({ event }: { event: Json<EventDetails> }) => (
  <Fact term="Gates">
    <ul className="grid gap-4">
      {describeGates(event).map(({ id, name, note, admits, coordinates }) => (
        <li key={id}>
          <p className="font-bold break-words">{name}</p>
          {(admits || note) && (
            <p className="break-words text-mute">{[admits, note].filter(Boolean).join('. ')}</p>
          )}
          {coordinates && <MapsLink place={{ ...event.venue, coordinates }} placeLabel={name} />}
        </li>
      ))}
    </ul>
    <p className="mt-3 text-mute">Your ticket names your gate.</p>
  </Fact>
);
