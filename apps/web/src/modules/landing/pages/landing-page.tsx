import { SoundSwitch } from '@/common/components/sound-switch';
import { formatCount } from '@/common/helpers/format';
import { LiveTicket } from '@/modules/landing/components/live-ticket';
import { Opening } from '@/modules/landing/components/opening';
import { RoomZoom } from '@/modules/landing/components/room-zoom';
import { SaleFloor } from '@/modules/landing/components/sale-floor';
import { ShowProvider } from '@/modules/landing/components/show';
import { OpenStore, VisitorProvider } from '@/modules/landing/components/visitor';
import { stadium } from '@/modules/landing/helpers/stadium';
import '@/modules/landing/landing.css';

const WIDE = 'mx-auto w-full max-w-[90rem] px-5 lg:px-12';
const HEADING = 'display text-[clamp(3.25rem,15vw,4.5rem)] lg:text-[clamp(5rem,7.4vw,7.75rem)]';

/** For someone who may want to sell: a sale to try, a ticket to break and a room to walk around in. */
export const LandingPage = () => {
  const { seatCount } = stadium();
  return (
    <VisitorProvider>
      <ShowProvider>
        <main>
          <Opening />

          <section id="sale" aria-labelledby="sale-title" className="ambient py-16 lg:py-20">
            <div className={WIDE}>
              <SaleFloor>
                <h2
                  id="sale-title"
                  className="display text-[clamp(3.25rem,15vw,4.5rem)] lg:text-[5.25rem]"
                >
                  It just went on sale
                </h2>
                <p className="mt-5 text-xl leading-snug text-mute">
                  Pick a seat before someone else does. Hold it, and it is yours while you pay. Run
                  out of time, and the next person gets it.
                </p>
              </SaleFloor>
            </div>
          </section>

          <section id="ticket" className="bg-rani py-16 text-[#1a0009] lg:py-20">
            <div className={WIDE}>
              <LiveTicket />
            </div>
          </section>

          <section
            aria-labelledby="room-title"
            className="land-light bg-ink py-16 text-canvas lg:py-28"
          >
            <div className={`${WIDE} grid gap-x-20 gap-y-10 lg:grid-cols-2 lg:items-center`}>
              <div className="contents lg:block">
                <h2 id="room-title" className={HEADING}>
                  Bring the room you have
                </h2>
                <div className="max-lg:order-last lg:mt-10">
                  <p className="max-w-[34rem] text-xl leading-snug font-semibold lg:text-2xl">
                    This example ground has {formatCount(seatCount)} seats, and all of them are
                    drawn. A back room with sixty chairs works the same way: you give us the layout,
                    buyers get the map.
                  </p>
                  <dl className="mt-9 max-w-[34rem] border-t-2 border-canvas">
                    <Term name="Your own store">
                      One page with your name on it, for all your events. Every event gets its own
                      poster.
                    </Term>
                    <Term name="Ways to pay">UPI and cards, through Razorpay.</Term>
                    <Term name="No passwords">
                      Buyers sign in with a code by email, or a passkey.
                    </Term>
                  </dl>
                </div>
              </div>
              <RoomZoom seatCount={seatCount} />
            </div>
          </section>

          <section className="land-ground overflow-hidden pt-16 lg:pt-24">
            <div className={`${WIDE} flex flex-wrap items-end justify-between gap-x-16 gap-y-8`}>
              <h2 className="display max-w-[14ch] text-[clamp(2.75rem,12vw,4rem)] lg:text-[clamp(4rem,6vw,6.25rem)]">
                Kataar is Hindi for a line of people. Give yours a seat.
              </h2>
              <div className="flex flex-wrap gap-3.5 max-sm:w-full lg:pb-3">
                <OpenStore className="btn land-dark max-sm:grow" />
              </div>
            </div>
            <div className={`${WIDE} land-sounds pt-12`}>
              <SoundSwitch />
            </div>
            <p
              lang="hi"
              aria-hidden
              className="mt-10 px-[2vw] font-display text-[47vw] leading-[0.8] whitespace-nowrap select-none lg:mt-14"
            >
              कतार
            </p>
          </section>
        </main>
      </ShowProvider>
    </VisitorProvider>
  );
};

const Term = ({ name, children }: { name: string; children: string }) => {
  return (
    <div className="grid gap-x-6 border-b border-canvas/25 py-4 text-lg leading-snug sm:grid-cols-[11rem_1fr]">
      <dt className="font-extrabold">{name}</dt>
      <dd>{children}</dd>
    </div>
  );
};
