import { addressLine, type EventDetails, type Json } from '@kataar/shared';
import type { ReactNode } from 'react';
import { MapsLink } from '@/common/components/maps-link';
import { ageInWords } from '@/common/helpers/age';
import { languagesInWords } from '@/common/helpers/languages';
import { About } from '@/modules/event/components/about';
import { gatesOf } from '@/modules/event/helpers/know';

/** What somebody would be sorry to learn only at the gate. */
export function GoodToKnow({ event }: { event: Json<EventDetails> }) {
  const { minAge, languages, terms, venue } = event;
  const gates = gatesOf(event);
  return (
    <>
      <section aria-labelledby="good-to-know" className="mt-14 max-w-[40rem]">
        <h2 id="good-to-know" className="text-2xl font-bold tracking-[-0.02em]">
          Good to know
        </h2>
        <dl className="mt-3 divide-y divide-line border-y border-line">
          <Fact term="Age">{ageInWords(minAge)}</Fact>
          {languages.length > 0 && <Fact term="Language">{languagesInWords(languages)}</Fact>}
          <Fact term="Getting there">
            <p className="font-bold">{venue.name}</p>
            <p className="break-words text-mute">{addressLine(venue)}</p>
            <MapsLink place={venue} of={venue.name} />
          </Fact>
          {gates.length > 0 && (
            <Fact term="Gates">
              <ul className="grid gap-4">
                {gates.map((gate) => (
                  <li key={gate.id}>
                    <p className="font-bold break-words">{gate.name}</p>
                    {(gate.lets || gate.note) && <p className="break-words text-mute">{[gate.lets, gate.note].filter(Boolean).join('. ')}</p>}
                    {gate.coordinates && <MapsLink place={{ ...venue, coordinates: gate.coordinates }} of={gate.name} />}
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
}

const Fact = ({ term, children }: { term: string; children: ReactNode }) => (
  <div className="grid gap-x-6 gap-y-1 py-4 sm:grid-cols-[9rem_1fr]">
    <dt className="font-semibold text-mute">{term}</dt>
    <dd className="min-w-0 text-lg leading-snug">{children}</dd>
  </div>
);
