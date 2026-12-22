import type { Metadata } from 'next';
import Link from 'next/link';
import '@/components/landing/landing.css';
import { LiveTicket } from '@/components/landing/live-ticket';
import { Opening } from '@/components/landing/opening';
import { RoomZoom } from '@/components/landing/room-zoom';
import { SaleFloor } from '@/components/landing/sale-floor';
import { ShowProvider } from '@/components/landing/show';
import { stadium } from '@/components/landing/stadium';
import { formatCount } from '@/lib/format';

export const metadata: Metadata = {
  title: { absolute: 'Kataar: sell out the big night' },
  description: 'Kataar sells tickets for shows people queue for. Buyers pick the exact seat, and no seat is ever sold twice.',
};

const WIDE = 'mx-auto w-full max-w-[90rem] px-5 lg:px-12';
const HEADING = 'display text-[clamp(3.25rem,15vw,4.5rem)] lg:text-[clamp(5rem,7.4vw,7.75rem)]';

export default function Home() {
  const demoStore = process.env.NEXT_PUBLIC_DEMO_STORE;
  const { seatCount } = stadium();
  return (
    <ShowProvider>
      <main>
        <Opening demoStore={demoStore} />

        <section id="sale" aria-labelledby="sale-title" className="ambient py-16 lg:py-20">
          <div className={WIDE}>
            <SaleFloor>
              <h2 id="sale-title" className="display text-[clamp(3.25rem,15vw,4.5rem)] lg:text-[5.25rem]">
                It just went on sale
              </h2>
              <p className="mt-5 text-xl leading-snug text-mute">Pick a seat before someone else does. Hold it, and it is yours while you pay. Run out of time, and the next person gets it.</p>
            </SaleFloor>
          </div>
        </section>

        <section id="ticket" className="bg-rani py-16 text-[#1a0009] lg:py-20">
          <div className={WIDE}>
            <LiveTicket />
          </div>
        </section>

        <section aria-labelledby="room-title" className="land-light bg-ink py-16 text-canvas lg:py-28">
          <div className={`${WIDE} grid gap-x-20 gap-y-10 lg:grid-cols-2 lg:items-center`}>
            <div className="contents lg:block">
              <h2 id="room-title" className={HEADING}>
                Bring the room you have
              </h2>
              <div className="max-lg:order-last lg:mt-10">
                <p className="max-w-[34rem] text-xl leading-snug font-semibold lg:text-2xl">
                  This example ground has {formatCount(seatCount)} seats, and all of them are drawn. A back room with sixty chairs works the same way: you give us the layout, buyers get the map.
                </p>
                <dl className="mt-9 max-w-[34rem] border-t-2 border-canvas">
                  <Term name="Your own store">One page with your name on it, for all your shows. Every show gets its own poster.</Term>
                  <Term name="Ways to pay">UPI and cards, through Razorpay.</Term>
                  <Term name="No passwords">Buyers sign in with a code by email, or a passkey.</Term>
                </dl>
              </div>
            </div>
            <RoomZoom seatCount={seatCount} />
          </div>
        </section>

        <section className="land-ground overflow-hidden pt-16 lg:pt-24">
          <div className={`${WIDE} flex flex-wrap items-end justify-between gap-x-16 gap-y-8`}>
            <h2 className="display max-w-[14ch] text-[clamp(2.75rem,12vw,4rem)] lg:text-[clamp(4rem,6vw,6.25rem)]">Kataar is Hindi for queue. Give yours a seat.</h2>
            <div className="flex flex-wrap gap-3.5 max-sm:w-full lg:pb-3">
              {demoStore && (
                <Link href={`/${demoStore}`} className="btn land-dark max-sm:grow">
                  Open the demo store
                </Link>
              )}
              <a href="#top" className={`btn max-sm:grow ${demoStore ? '' : 'land-dark'}`}>
                Name another show
              </a>
            </div>
            <p className="w-full max-w-[34rem] text-xl leading-snug font-bold">Bought a ticket already? It is in the store you bought it from. Open the link the organizer shared with you.</p>
          </div>
          <p lang="hi" aria-hidden className="mt-10 px-[2vw] font-display text-[47vw] leading-[0.8] whitespace-nowrap select-none lg:mt-14">
            कतार
          </p>
        </section>
      </main>
    </ShowProvider>
  );
}

function Term({ name, children }: { name: string; children: string }) {
  return (
    <div className="grid gap-x-6 border-b border-canvas/25 py-4 text-lg leading-snug sm:grid-cols-[11rem_1fr]">
      <dt className="font-extrabold">{name}</dt>
      <dd>{children}</dd>
    </div>
  );
}
