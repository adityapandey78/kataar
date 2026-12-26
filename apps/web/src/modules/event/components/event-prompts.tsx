import { AddToCalendar } from '@/common/components/add-to-calendar';
import { ButtonLink } from '@/common/components/button';
import { Rupee, Ticket } from '@/common/components/icons';
import { BUTTON_TONE } from '@/common/constants/looks';
import { eventDate, plural } from '@/common/helpers/format';
import { linesInWords } from '@/common/helpers/seat-text';
import { Prompt } from '@/modules/event/components/prompt';
import type { EventScreenProps } from '@/modules/event/types/event';

/** They pay for what they hold, or it runs out, before they choose again. */
export const ActiveHoldPrompt = ({ event, activeHold }: EventScreenProps) =>
  activeHold && (
    <Prompt
      text={
        <>
          <strong className="block text-lg font-bold">You already hold tickets here</strong>
          <span className="text-mute">
            They stay held until {eventDate(activeHold.until, event.venue.timezone).time}. Pay for
            them first. If you do not, they go back on sale then, and you can choose again.
          </span>
        </>
      }
    >
      <ButtonLink href={activeHold.href} tone={BUTTON_TONE.PRIMARY} className="max-lg:w-full">
        <Rupee />
        Finish paying
      </ButtonLink>
    </Prompt>
  );

export const OwnedTicketsPrompt = ({ storeSlug, event, ownedTickets }: EventScreenProps) =>
  ownedTickets && (
    <Prompt
      text={
        <>
          <strong className="block text-lg font-bold">You are going</strong>
          <span className="text-mute">
            {plural(ownedTickets.lines.length, 'ticket')}, {linesInWords(ownedTickets.lines)}
          </span>
        </>
      }
    >
      <ButtonLink href={ownedTickets.href} className="max-lg:w-full">
        <Ticket />
        Show ticket
      </ButtonLink>
      {!event.isPass && (
        <AddToCalendar
          event={{
            ...event,
            venue: event.venue.name,
            address: event.venue.address,
            city: event.venue.city,
          }}
          path={`/${storeSlug}/events/${event.id}`}
          className="lg:col-span-2"
        />
      )}
    </Prompt>
  );
