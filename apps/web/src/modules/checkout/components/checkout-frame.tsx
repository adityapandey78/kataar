import type { CSSProperties, ReactNode } from 'react';

interface Props {
  glow: string;
  /** What hangs from the slot. */
  ticket: ReactNode;
  /** On a phone it is only in the way of the words once there is no ticket to come. */
  hideTicket?: boolean;
  children: ReactNode;
}

/** The two halves of every checkout: how it stands, and the ticket in the machine. */
export const CheckoutFrame = ({ glow, ticket, hideTicket = false, children }: Props) => (
  <div className="ambient" style={{ '--glow': glow, '--glow-x': '72%' } as CSSProperties}>
    <div className="mx-auto grid max-w-[84rem] gap-10 px-5 pt-24 lg:grid-cols-[minmax(0,1fr)_25rem] lg:gap-24 lg:px-10 lg:pt-32">
      {children}
      <div className={hideTicket ? 'max-lg:hidden' : ''}>
        {/* The slot the ticket hangs from, and prints out of once it is paid for */}
        <div
          aria-hidden
          className="relative z-10 -mx-2 h-3.5 rounded-full bg-[#030204] shadow-[inset_0_2px_3px_#000,0_1px_0_rgb(255_255_255/.3),0_0_0_1px_rgb(255_255_255/.12)]"
        />
        <div className="-mt-1.5 [clip-path:inset(0_-5rem_-6rem)]">{ticket}</div>
      </div>
    </div>
  </div>
);

/** The house lights, half down. */
export const DIM = '#3a3340';
