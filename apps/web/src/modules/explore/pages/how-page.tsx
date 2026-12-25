import type { ReactNode } from 'react';
import {
  EVENTS_FOR_CHOICE,
  EVENTS_FOR_SHELF,
  MOST_OF_CITY,
  MOST_OF_ORGANIZER,
  TELLING_DESCRIPTION,
} from '@kataar/shared';
import { TextLink } from '@/common/components/text-link';
import { ROUTE } from '@/common/constants/routes';

/** What the API does in `modules/discover`. A rule that changes there changes here on the same day, with this date. */
const LAST_CHANGED = '25 December 2026';

export const HowPage = () => {
  return (
    <article className="mx-auto max-w-[84rem] px-5 pt-20 pb-10 lg:px-10 lg:pt-28">
      <h1 className="display text-[clamp(2.75rem,12vw,4rem)] lg:text-[5rem]">
        How we order events
      </h1>
      <div className="mt-6 grid max-w-2xl gap-4 text-lg text-mute">
        <p className="text-ink">
          Soonest first. That is the rule for every list on Kataar. The rest of this page is the
          small print, in normal size.
        </p>

        <Part title="In a list">
          <Points>
            <li>The event that starts first stands first.</li>
            <li>
              What is running already, such as an exhibition, comes after today&apos;s events.
              Otherwise it would sit on top for weeks.
            </li>
            <li>
              A full day shows a few of its events, and a button leads to all of them. Among the
              few, everybody has a place before one organizer has a third.
            </li>
            <li>
              An event on several dates stands there once, with the next date that has places. A
              date added later does not make it new again.
            </li>
            <li>Sold out events stay where they are, in grey. Places do come back.</li>
            <li>You can also sort by lowest price or by newly added.</li>
            <li>
              A search shows events that have every word you typed. Then it is soonest first again.
            </li>
          </Points>
        </Part>

        <Part title="On a shelf">
          <p>
            &quot;This weekend&quot;, &quot;New this week&quot; and &quot;Elsewhere in India&quot;
            have room for a few events only. Four things decide, the most important first:
          </p>
          <ol className="grid list-decimal gap-2 pl-6">
            <li>It fits the shelf: the days and the city.</li>
            <li>It has places left.</li>
            <li>
              It has a poster, a description and an address, so that you know what you are going to.
              In a place with {EVENTS_FOR_CHOICE} events or more, the others are left out. With
              fewer, they stand behind.
            </li>
            <li>
              No organizer gets more than {MOST_OF_ORGANIZER} places on one shelf, and no city more
              than {MOST_OF_CITY} on &quot;Elsewhere in India&quot;. After that, soonest first.
            </li>
          </ol>
          <p>A shelf with fewer than {EVENTS_FOR_SHELF} events is not shown.</p>
        </Part>

        <Part title="Picked by Kataar">
          <p>
            These lists are made by a person who thinks the events are worth your evening. Nobody
            pays for it, and no organizer appears twice in a row in one city. What is over, sold out
            or no longer on Explore leaves the list by itself.
          </p>
        </Part>

        <Part title="What does not count">
          <Points>
            <li>
              <strong className="text-ink">Money.</strong> Nobody can pay to stand higher, on a
              shelf or on Explore at all. If that ever changes, it will be written on the card, and
              here first.
            </li>
            <li>How many tickets an event has sold, and how many people looked at it.</li>
            <li>How big or how well known the organizer is.</li>
            <li>Who you are, and what you looked at before. Everyone sees the same order.</li>
          </Points>
        </Part>

        <Part title="Who is on Explore">
          <p>
            Anyone can sell tickets on Kataar with their own link. Explore shows an organizer only
            after a person at Kataar has looked at the store: the name, a phone number that somebody
            answers, and a venue or an earlier event. That is a check and not a guarantee. If
            something looks wrong, tell us with &quot;Report this event&quot; at the foot of its
            page.
          </p>
        </Part>

        <Part title="If you run events">
          <Points>
            <li>
              Three things get you onto shelves: a poster, a description of at least{' '}
              {TELLING_DESCRIPTION} characters, and the address.
            </li>
            <li>
              A trek, a run or anything else out there stands under Outdoor activities once it says
              how hard it is and what happens in bad weather. Everywhere else it shows without that.
            </li>
            <li>Putting an event on sale earlier does not move it up. The date decides.</li>
          </Points>
        </Part>

        <p className="mt-10">
          Last changed on {LAST_CHANGED}. When we change a rule, we change this page on the same
          day.
        </p>
        <p>
          <TextLink href={ROUTE.EXPLORE}>Back to Explore</TextLink>
        </p>
      </div>
    </article>
  );
};

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-8 grid gap-4">
    <h2 className="text-2xl font-bold tracking-[-0.02em] text-ink">{title}</h2>
    {children}
  </section>
);

const Points = ({ children }: { children: ReactNode }) => (
  <ul className="grid list-disc gap-2 pl-6">{children}</ul>
);
