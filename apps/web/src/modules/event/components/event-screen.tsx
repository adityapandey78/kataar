'use client';

import { type CSSProperties, memo, useState } from 'react';
import { ButtonLink } from '@/common/components/button';
import { Connection } from '@/common/components/connection';
import { Headline } from '@/common/components/headline';
import { Notice } from '@/common/components/notice';
import { Poster } from '@/common/components/poster';
import { ActionLink } from '@/common/components/text-button';
import { TextLink } from '@/common/components/text-link';
import { CATEGORIES } from '@/common/constants/categories';
import { eventDate, formatDateTime } from '@/common/helpers/format';
import { paletteFor } from '@/common/helpers/poster-seed';
import { LONG_LIST } from '@/modules/event/constants';
import type { EventScreenProps } from '@/modules/event/types';
import { About } from '@/modules/event/components/about';
import { Opening } from '@/modules/event/components/opening';
import { SeatSheet } from '@/modules/event/components/seat-sheet';
import { SectionList } from '@/modules/event/components/section-list';
import { SelectionBar } from '@/modules/event/components/selection-bar';
import { VenueMap } from '@/modules/event/components/venue-map';
import { WaitingRoom } from '@/modules/event/components/waiting-room';

/** While a clock runs the page is drawn every second, and its large drawings need not be. */
const StillPoster = memo(Poster);

const scrolling = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

/** Brings a standing section's row into view, where its places are chosen. */
function showInList(sectionId: string) {
  const row = document.getElementById(`section-${sectionId}`);
  const folded = row?.closest('details');
  if (folded) folded.open = true;
  row?.scrollIntoView({ block: 'center', behavior: scrolling() });
}

/** To the seats, with the keyboard as well. */
function lookAtSeats() {
  const heading = document.getElementById('sections');
  heading?.scrollIntoView({ behavior: scrolling() });
  heading?.focus({ preventScroll: true });
}

/** What the map answers when a free seat is tapped too early. */
function whyNotYet({ event, viewer, opensAt, room }: EventScreenProps): string | null {
  if (opensAt !== null) return `Sales open ${formatDateTime(opensAt, event.venue.timezone)}`;
  if (room !== null && room.step.name !== 'inside') return 'Choose when it is your turn';
  return viewer === null ? 'Sign in to choose seats' : null;
}

export function EventScreen(props: EventScreenProps) {
  const { storeSlug, storeName, exploreHref, event, viewer, signInHref, live, availability, map, openSection, activeHoldHref, selection, busy, error, opensAt, room, onToggleSeat } = props;
  const { weekday, day, month, year, time } = eventDate(event.startsAt, event.venue.timezone);
  const closed = event.status === 'closed';
  const soldOut = event.sections.length > 0 && event.sections.every((section) => availability[section.id]?.left === 0);
  const inside = room?.step.name === 'inside';
  const open = !closed && opensAt === null && (room === null || inside);
  const known = room === null || inside;
  const canChoose = open && viewer !== null && !soldOut && activeHoldHref === null;
  // Someone who saw the countdown sees it turn into the opening. Whoever comes later finds the usual page.
  const [sawCountdown] = useState(opensAt !== null);
  const showsOpening = !closed && room === null && (sawCountdown || opensAt !== null);
  const waits = !closed && (room !== null || showsOpening);
  // Said where someone is looking: at the top while they wait, at the seats once they choose
  const whileWaiting = open || closed ? null : error;
  const about = event.description && <About text={event.description} />;

  return (
    <div className="ambient" style={{ '--glow': paletteFor(event.id).ground, '--glow-x': '78%' } as CSSProperties}>
      <div className="relative lg:hidden">
        <StillPoster seed={event.id} className={`${waits ? 'h-[13rem]' : 'h-[23rem]'} !rounded-none [mask-image:linear-gradient(#000_50%,transparent_96%)]`} />
        <div aria-hidden className="absolute inset-x-0 top-0 h-32 bg-linear-to-b from-canvas/90 to-transparent" />
      </div>
      <div className="mx-auto grid max-w-[84rem] px-5 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-20 lg:px-10 lg:pt-32">
        <div className="relative -mt-24 min-w-0 lg:mt-0">
          {exploreHref && (
            <ActionLink href={exploreHref} className="mb-3 gap-2 lg:-mt-4 lg:mb-6">
              <svg aria-hidden viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M11.5 4l-6 6 6 6M5.5 10H18" />
              </svg>
              Back to Explore
            </ActionLink>
          )}
          <Headline max={18}>{event.name}</Headline>
          <p className="mt-5 text-lg font-semibold lg:mt-7 lg:text-xl">{CATEGORIES[event.category].one}</p>
          <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-4">
            <div>
              <dt className="label text-mute">Date</dt>
              <dd className="mt-1 text-lg leading-tight font-semibold">
                {weekday}, {day} {month} {year}
                <br />
                {time}
              </dd>
            </div>
            <div>
              <dt className="label text-mute">Venue</dt>
              <dd className="mt-1 text-lg leading-tight font-semibold">
                <TextLink href={`/explore?${new URLSearchParams({ q: event.venue.name })}`}>{event.venue.name}</TextLink>
                {event.venue.city && (
                  <>
                    <br />
                    {event.venue.city}
                  </>
                )}
              </dd>
            </div>
          </dl>

          {!closed && room !== null && <WaitingRoom {...props} room={room} soldOut={soldOut} error={whileWaiting} />}
          {showsOpening && <Opening {...props} error={whileWaiting} soldOut={soldOut} choosing={selection.count > 0} onLook={lookAtSeats} />}
          {/* Nobody whose turn has come should have to get past it to the seats */}
          {room === null && about}

          {closed && <Verdict title="Sales have closed" body="Tickets for this event are no longer on sale. If you already have one, it is in My tickets." />}
          {!waits && !closed && soldOut && <Verdict title="Sold out" body="Every place is taken. Seats come back when someone runs out of time to pay, and this page updates by itself when they do." />}

          <section aria-labelledby="sections" className="mt-12">
            <div className="flex items-end justify-between gap-4 border-b border-line pb-4">
              <h2 id="sections" tabIndex={-1} className="text-2xl font-bold tracking-[-0.02em] outline-none lg:text-3xl">
                {headingFor(open, closed || soldOut)}
              </h2>
              {!closed && known && <Connection live={live} />}
            </div>
            {!closed && room !== null && <p className="mt-4 text-mute">{known ? 'Every place shown as free is free right now.' : 'Have a look around while you wait. Which places are free shows when it is your turn.'}</p>}
            {open && viewer === null && !soldOut && (
              <Prompt text="Sign in first, so the seats you choose are held in your name.">
                <ButtonLink href={signInHref} tone="rani" className="max-lg:w-full">
                  Sign in to choose
                </ButtonLink>
              </Prompt>
            )}
            {activeHoldHref && (
              <Prompt text="You are already holding tickets for this event. Pay for them, or let them go, before you choose again.">
                <ButtonLink href={activeHoldHref} tone="rani" className="max-lg:w-full">
                  Finish paying
                </ButtonLink>
              </Prompt>
            )}
            {map && !closed && (
              <VenueMap
                map={map}
                sections={event.sections}
                known={known}
                canChoose={canChoose && !busy}
                whyNot={whyNotYet(props)}
                limit={selection.count >= event.maxTicketsPerHold ? event.maxTicketsPerHold : null}
                onToggleSeat={onToggleSeat}
                onStandingSection={showInList}
              />
            )}
            {map && event.sections.length > LONG_LIST ? (
              <details className="group mt-6">
                <summary className="btn w-full list-none" data-size="small">
                  <span className="group-open:hidden">Show all {event.sections.length} sections</span>
                  <span className="hidden group-open:inline">Hide the sections</span>
                </summary>
                <SectionList {...props} canChoose={canChoose} closed={closed} known={known} />
              </details>
            ) : (
              <SectionList {...props} canChoose={canChoose} closed={closed} known={known} />
            )}
          </section>

          {error && (open || closed) && openSection === null && (
            <div className="mt-6">
              <Notice error>{error}</Notice>
            </div>
          )}
          {room !== null && about}

          <p className="mt-14 border-t border-line pt-5 text-mute">
            Sold by {storeName}. <TextLink href={`/${storeSlug}`}>See everything they sell</TextLink>
          </p>

          {canChoose && (inside || selection.count > 0) && openSection === null && (
            <div className="sticky bottom-4 z-20 mt-10 lg:bottom-6">
              <SelectionBar {...props} onLook={lookAtSeats} />
            </div>
          )}
        </div>
        <div className="max-lg:hidden">
          <StillPoster seed={event.id} name={event.name} className="sticky top-10 aspect-[4/5] rotate-[1.5deg]" />
        </div>
      </div>
      {canChoose && openSection && <SeatSheet {...props} openSection={openSection} />}
    </div>
  );
}

function headingFor(open: boolean, over: boolean): string {
  if (over) return 'Tickets';
  return open ? 'Choose your place' : 'Places and prices';
}

/** What to do before seats can be chosen. In the page, not floating over it, so it never covers the map. */
function Prompt({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <div className="mt-6 grid gap-4 rounded-xl bg-lifted p-5 shadow-[inset_0_1px_0_rgb(255_255_255/.18),0_0_0_1px_var(--color-line)] lg:grid-cols-[1fr_auto] lg:items-center lg:gap-8 lg:py-4 lg:pr-4 lg:pl-6">
      <p className="leading-snug font-medium">{text}</p>
      {children}
    </div>
  );
}

function Verdict({ title, body }: { title: string; body: string }) {
  return (
    <div className="mt-12">
      <h2 className="display text-5xl text-rani lg:text-6xl">{title}</h2>
      <output className="mt-4 block max-w-lg text-lg text-mute">{body}</output>
    </div>
  );
}
