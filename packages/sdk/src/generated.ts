// Made by scripts/generate.ts from openapi.json. Change the API, not this file.

import { Client, type KataarOptions, part, type RequestOptions } from './client.ts';

export interface Booking {
  id: string;
  holdId: string;
  eventId: string;
  /** In the currency's smallest unit, such as paise. */
  totalMinor: number;
  /** ISO 4217, such as INR. */
  currency: string;
  /** Null: you did not say. */
  paidBy: 'cash' | 'upi' | 'card' | 'free' | null;
  createdAt: string;
  seatIds: string[];
  generalAdmission: {
    sectionId: string;
    quantity: number;
  }[];
}

export interface BoxOfficeSale {
  paidBy?: 'cash' | 'upi' | 'card' | 'free' | null;
  buyerName?: string | null;
  buyerEmail?: string | null;
}

export interface ChangedEvent {
  venueId: string;
  name: string;
  /** A picture that is `ready`. Null: we draw a poster. Left out of a change: it stays. */
  posterId?: string | null;
  /** A video that is `ready`. Null: none. Left out of a change: it stays. */
  videoId?: string | null;
  /** What is said in the video, for whoever cannot hear it. */
  videoWords?: string | null;
  description?: string;
  /** Decides the category, and where buyers find the event. */
  type?: EventType;
  /** What you call it when no `type` fits. Buyers do not see it, and Kataar makes new types from it. */
  suggestedType?: string;
  /** Only for an event with neither `type` nor `suggestedType`. */
  category?: 'music' | 'nightlife' | 'comedy' | 'theatre' | 'dance' | 'sports' | 'outdoors' | 'festival' | 'workshop' | 'food' | 'talk' | 'exhibition' | 'other';
  /** Left out: all ages. */
  minAge?: number;
  /** Somebody has said that everybody may come. Buyers read the same without it, and your own page goes on asking. */
  allAges?: boolean;
  /** What is spoken or sung. */
  languages?: ('en' | 'hi' | 'as' | 'bho' | 'bn' | 'gu' | 'kn' | 'kok' | 'ks' | 'ml' | 'mr' | 'ne' | 'or' | 'pa' | 'sa' | 'sd' | 'ta' | 'te' | 'ur')[];
  /** House rules in your own words. Buyers see them before they pay. */
  terms?: string;
  /** Who is on stage, in the order of the bill. Buyers find the event by these names. You need their permission to use name and picture. */
  performers?: {
    /** Of an entry that the event has already, so that it stays the same one under another name. */
    id?: string;
    name: string;
    role?: string | null;
    /** A picture that is `ready`. Null: none. Left out: as it is. */
    pictureId?: string | null;
  }[];
  /** Who pays for it. They stand at the end of the page. */
  sponsors?: {
    /** Of an entry that the event has already, so that it stays the same one under another name. */
    id?: string;
    name: string;
    role?: string | null;
    /** A picture that is `ready`. Null: none. Left out: as it is. */
    pictureId?: string | null;
    link?: string | null;
  }[];
  /** How hard it is. `everyone`, `easy`, `fitness` and `experience` are for outings, the other three for classes; buyers read only a word that fits the type. An outing stands under Outdoor activities once this and `weather` are said. */
  level?: 'everyone' | 'easy' | 'fitness' | 'experience' | 'beginners' | 'practice' | 'advanced' | null;
  included?: string[];
  notIncluded?: string[];
  /** What people should bring. It stands on their tickets too. */
  bring?: string[];
  /** What happens in bad weather. */
  weather?: 'goes_ahead' | 'may_move' | 'may_be_off' | null;
  /** In your own words, closed days too: "Tue to Sun, 11:00 am to 7:00 pm. Closed on Mondays." */
  openingHours?: string | null;
  /** Null: as usual for its type. */
  setting?: 'indoors' | 'outdoors' | 'both' | null;
  /** Made for them, not only allowed. Null: as usual for its type. */
  forChildren?: boolean | null;
  /** With its offset, such as 2027-01-10T19:30:00+05:30. */
  startsAt: string;
  /** On another day for several days on one ticket. The money leaves two days later. Left out: two days after the start. */
  endsAt?: string;
  /** Your software filled `endsAt` in, and nobody has looked at it yet. Your own page then asks whether it is right. For an end within six hours of the start. */
  endIsGuess?: boolean;
  /** When people may come in, at most a day before the start. */
  doorsAt?: string;
  /** How long a buyer has to pay. */
  holdTtlSeconds?: number;
  maxTicketsPerHold?: number;
  /** For all orders of one signed-in buyer together, at least `maxTicketsPerHold`. Left out: no limit. */
  maxTicketsPerPerson?: number;
  /** When buyers can start to buy online. Left out: when the event is published. */
  salesOpenAt?: string;
  /** Until when buyers can buy online, at most until the end of the event. Left out: until it starts. */
  salesEndAt?: string;
  /** Buyers queue for their turn instead of all choosing seats at once. */
  waitingRoom?: boolean;
  /** Left out: yes for a new event, and as it was for one that is changed. False: only people with your link find it. */
  onExplore?: boolean;
  ticketTypes: {
    name: string;
    /** In the currency's smallest unit, such as paise. */
    priceMinor: number;
    /** ISO 4217, such as INR. */
    currency: string;
    sectionIds: string[];
    /** Tickets that go on sale one batch after the other. Left out: all at one price. */
    batches?: {
      /** Buyers see it, such as Early bird. */
      name: string;
      /** Never lower than that of the batch before it. Of the last one: the `priceMinor` of its ticket type. */
      priceMinor: number;
      /** Null or left out: as soon as the one before is over. If that is still on sale at this time, it opens after it. */
      opensAt?: string | null;
      /** Every batch but the last has an end, a `quantity` or both. The last one sells the rest. */
      endsAt?: string | null;
      /** How many tickets there are at this price. All batches together: fewer than the type has places. */
      quantity?: number | null;
    }[];
  }[];
  /** Standing sections that sell fewer places than they have. */
  sectionLimits?: {
    sectionId: string;
    places: number;
  }[];
  /** The same event on more dates. Each is an event of its own with its own places and sales, and buyers see one card for all of them. */
  moreDates?: {
    startsAt: string;
    /** This and the two below, left out: as far from the start as on the first date. Null: none. */
    endsAt?: string | null;
    doorsAt?: string | null;
    salesEndAt?: string | null;
  }[];
  /** The `version` you read. When the event has changed since, the answer is 409. Left out: whatever is there now. */
  version?: string;
}

export interface ChangedMap {
  sections: {
    id: string;
    placement: {
      x: number;
      y: number;
      rotation: number;
      curveRadius?: number;
      width?: number;
      depth?: number;
    };
  }[];
  stage?: {
    label: string;
    shape: 'rectangle' | 'ellipse';
    x: number;
    y: number;
    width: number;
    depth: number;
  };
}

export interface ChangedPlace {
  address: string | null;
  coordinates: {
    /** Google Maps copies it first. */
    latitude: number;
    longitude: number;
  } | null;
  gates: {
    /** As it is written at the venue, such as "Gate 4". */
    name: string;
    coordinates: {
      /** Google Maps copies it first. */
      latitude: number;
      longitude: number;
    } | null;
    note: string | null;
    /** Whose tickets say to enter here. A section has one gate at most. */
    sectionIds: string[];
  }[];
}

export interface Checkout {
  id: string;
  holdId: string;
  provider: 'razorpay' | 'stripe';
  status: 'opening' | 'awaiting_payment' | 'completed' | 'refunding' | 'refunded' | 'failed' | 'expired';
  /** All that the buyer pays: the hold's `totalMinor` and its `bookingFeeMinor`. */
  amountMinor: number;
  /** ISO 4217, such as INR. */
  currency: string;
  /** What the payment provider's own checkout needs to open. */
  clientParams: Record<string, string> | null;
  bookingId: string | null;
  failureReason: string | null;
  createdAt: string;
  expiresAt: string;
  refunds: {
    id: string;
    reason: 'late_payment' | 'duplicate_payment' | 'organizer_request' | 'buyer_request';
    status: 'pending' | 'succeeded' | 'failed';
    /** In the currency's smallest unit, such as paise. */
    amountMinor: number;
  }[];
}

export interface Event {
  id: string;
  venueId: string;
  name: string;
  /** Null: we draw one. */
  poster: Picture | null;
  video: ShownVideo | null;
  description: string | null;
  category: 'music' | 'nightlife' | 'comedy' | 'theatre' | 'dance' | 'sports' | 'outdoors' | 'festival' | 'workshop' | 'food' | 'talk' | 'exhibition' | 'other';
  type: EventType | null;
  suggestedType: string | null;
  /** Null: all ages. */
  minAge: number | null;
  /** Somebody has said so. */
  allAges: boolean;
  languages: ('en' | 'hi' | 'as' | 'bho' | 'bn' | 'gu' | 'kn' | 'kok' | 'ks' | 'ml' | 'mr' | 'ne' | 'or' | 'pa' | 'sa' | 'sd' | 'ta' | 'te' | 'ur')[];
  terms: string | null;
  performers: {
    /** Stays when you send it back with the list. */
    id: string;
    name: string;
    role: string | null;
    /** Null: we draw one. */
    picture: Picture | null;
  }[];
  sponsors: {
    /** Stays when you send it back with the list. */
    id: string;
    name: string;
    role: string | null;
    /** Null: we draw one. */
    picture: Picture | null;
    link: string | null;
  }[];
  level: 'everyone' | 'easy' | 'fitness' | 'experience' | 'beginners' | 'practice' | 'advanced' | null;
  included: string[];
  notIncluded: string[];
  bring: string[];
  weather: 'goes_ahead' | 'may_move' | 'may_be_off' | null;
  openingHours: string | null;
  /** Null: nobody said. */
  setting: 'indoors' | 'outdoors' | 'both' | null;
  /** Null: nobody said. */
  forChildren: boolean | null;
  startsAt: string;
  endsAt: string | null;
  /** The end was filled in, and nobody has said yet that it is right. */
  endIsGuess: boolean;
  doorsAt: string | null;
  status: 'draft' | 'on_sale' | 'closed';
  holdTtlSeconds: number;
  maxTicketsPerHold: number;
  maxTicketsPerPerson: number | null;
  salesOpenAt: string | null;
  salesEndAt: string | null;
  waitingRoom: boolean;
  onExplore: boolean;
  /** `waiting`: we have not checked your store yet. `not_yet` and `taken_off` come with our reason. */
  explore: {
    state: 'shown' | 'waiting' | 'not_yet' | 'off' | 'taken_off';
    reason: string | null;
  };
  /** Why Kataar has stopped its sales. Null: we have not. */
  stoppedBecause: string | null;
  /** When it was called off, for good. It is `closed` too. Null: it goes ahead. */
  cancelledAt: string | null;
  publishedAt: string | null;
  createdAt: string;
  /** Differs after every change. */
  version: string;
  ticketTypes: {
    id: string;
    name: string;
    /** In the currency's smallest unit, such as paise. */
    priceMinor: number;
    /** ISO 4217, such as INR. */
    currency: string;
    sectionIds: string[];
    /** In the order they sell. Empty: all at one price. */
    batches: {
      name: string;
      /** In the currency's smallest unit, such as paise. */
      priceMinor: number;
      opensAt: string | null;
      endsAt: string | null;
      quantity: number | null;
    }[];
  }[];
  sectionLimits: {
    sectionId: string;
    places: number;
  }[];
  /** The same for all dates of one event. Null: it has only one. */
  seriesId: string | null;
  /** One ticket for all dates of its series. */
  isPass: boolean;
}

export interface EventRow {
  capacity: number;
  sold: number;
  held: number;
  available: number;
  id: string;
  name: string;
  /** Null: we draw one. */
  poster: Picture | null;
  startsAt: string;
  endsAt: string | null;
  /** Null: it has only one date. */
  seriesId: string | null;
  /** One ticket for all dates of its series. */
  isPass: boolean;
  /** So many dates this row stands for: the numbers are of all of them, and the rest is of this one. */
  dates: number;
  status: 'draft' | 'on_sale' | 'closed';
  publishedAt: string | null;
  salesOpenAt: string | null;
  salesEndAt: string | null;
  waitingRoom: boolean;
  /** Why Kataar has stopped its sales. Null: we have not. */
  stoppedBecause: string | null;
  /** When it was called off, for good. It is `closed` too. Null: it goes ahead. */
  cancelledAt: string | null;
  /** `waiting`: we have not checked your store yet. `not_yet` and `taken_off` come with our reason. */
  explore: {
    state: 'shown' | 'waiting' | 'not_yet' | 'off' | 'taken_off';
    reason: string | null;
  };
  venue: {
    name: string;
    /** IANA, such as Asia/Kolkata. */
    timezone: string;
  };
  soldLastHour: number;
  sales: {
    /** In the currency's smallest unit, such as paise. */
    grossMinor: number;
    /** ISO 4217, such as INR. */
    currency: string;
  } | null;
}

/** More are added over time. */
export type EventType = 'film-and-pop' | 'indie-and-rock' | 'hip-hop' | 'electronic' | 'indian-classical' | 'ghazal-and-sufi' | 'folk-music' | 'jazz-and-blues' | 'devotional' | 'jams-and-karaoke' | 'club-nights' | 'themed-parties' | 'quiz-and-game-nights' | 'social-mixers' | 'stand-up' | 'comedy-open-mics' | 'improv-and-sketch' | 'plays' | 'musicals' | 'childrens-theatre' | 'magic-and-circus' | 'folk-theatre' | 'classical-and-folk-dance' | 'contemporary-dance' | 'social-dance' | 'matches' | 'match-screenings' | 'runs-and-rides' | 'tournaments' | 'treks' | 'camping' | 'water-sports' | 'adventure-sports' | 'nature-walks' | 'walks-and-day-trips' | 'garba' | 'holi' | 'new-year' | 'christmas' | 'celebrations' | 'music-festivals' | 'food-festivals' | 'fairs-and-markets' | 'fan-events' | 'art-and-book-festivals' | 'art-and-craft' | 'cooking' | 'photo-film-and-writing' | 'music-and-dance-classes' | 'yoga-and-wellness' | 'business-and-tech' | 'childrens-camps' | 'supper-clubs' | 'tastings' | 'feasts' | 'lectures' | 'poetry-and-storytelling' | 'conferences' | 'meetups' | 'art-and-photography' | 'immersive-shows' | 'trade-fairs';

export interface Greeting {
  id: string;
  /** Of the `performers` of the event it was asked for. */
  performerId: string;
  performer: string;
  /** `asked`: the link is out. `preparing`: a video came, and we make it ready. `arrived`: look at it. `shown`: buyers see it. `refused`: preparing it took too long, and the link is used up. */
  state: 'asked' | 'preparing' | 'arrived' | 'shown' | 'refused';
  /** Null once a video came through the link. */
  linkExpiresAt: string | null;
  /** Once it is there. */
  video: ShownVideo | null;
  /** Every date of the series shows it. */
  onAllDates: boolean;
  createdAt: string;
}

export interface GreetingToSend {
  id: string;
  /** Of the `performers` of the event it was asked for. */
  performerId: string;
  performer: string;
  /** `asked`: the link is out. `preparing`: a video came, and we make it ready. `arrived`: look at it. `shown`: buyers see it. `refused`: preparing it took too long, and the link is used up. */
  state: 'asked' | 'preparing' | 'arrived' | 'shown' | 'refused';
  /** Null once a video came through the link. */
  linkExpiresAt: string | null;
  /** Once it is there. */
  video: ShownVideo | null;
  /** Every date of the series shows it. */
  onAllDates: boolean;
  createdAt: string;
  /** Give it to the performer. It takes one video, for seven days, and this is the only answer that has it. */
  link: string;
}

export interface Hold {
  id: string;
  eventId: string;
  status: 'active' | 'confirmed' | 'released' | 'expired';
  /** In the currency's smallest unit, such as paise. */
  totalMinor: number;
  /** What the buyer pays Kataar on top of the total when they pay through a checkout, GST included. No part of your sales. */
  bookingFeeMinor: number;
  /** ISO 4217, such as INR. */
  currency: string;
  seatIds: string[];
  generalAdmission: {
    sectionId: string;
    quantity: number;
  }[];
  expiresAt: string;
}

export interface NewEvent {
  venueId: string;
  name: string;
  /** A picture that is `ready`. Null: we draw a poster. Left out of a change: it stays. */
  posterId?: string | null;
  /** A video that is `ready`. Null: none. Left out of a change: it stays. */
  videoId?: string | null;
  /** What is said in the video, for whoever cannot hear it. */
  videoWords?: string | null;
  description?: string;
  /** Decides the category, and where buyers find the event. */
  type?: EventType;
  /** What you call it when no `type` fits. Buyers do not see it, and Kataar makes new types from it. */
  suggestedType?: string;
  /** Only for an event with neither `type` nor `suggestedType`. */
  category?: 'music' | 'nightlife' | 'comedy' | 'theatre' | 'dance' | 'sports' | 'outdoors' | 'festival' | 'workshop' | 'food' | 'talk' | 'exhibition' | 'other';
  /** Left out: all ages. */
  minAge?: number;
  /** Somebody has said that everybody may come. Buyers read the same without it, and your own page goes on asking. */
  allAges?: boolean;
  /** What is spoken or sung. */
  languages?: ('en' | 'hi' | 'as' | 'bho' | 'bn' | 'gu' | 'kn' | 'kok' | 'ks' | 'ml' | 'mr' | 'ne' | 'or' | 'pa' | 'sa' | 'sd' | 'ta' | 'te' | 'ur')[];
  /** House rules in your own words. Buyers see them before they pay. */
  terms?: string;
  /** Who is on stage, in the order of the bill. Buyers find the event by these names. You need their permission to use name and picture. */
  performers?: {
    /** Of an entry that the event has already, so that it stays the same one under another name. */
    id?: string;
    name: string;
    role?: string | null;
    /** A picture that is `ready`. Null: none. Left out: as it is. */
    pictureId?: string | null;
  }[];
  /** Who pays for it. They stand at the end of the page. */
  sponsors?: {
    /** Of an entry that the event has already, so that it stays the same one under another name. */
    id?: string;
    name: string;
    role?: string | null;
    /** A picture that is `ready`. Null: none. Left out: as it is. */
    pictureId?: string | null;
    link?: string | null;
  }[];
  /** How hard it is. `everyone`, `easy`, `fitness` and `experience` are for outings, the other three for classes; buyers read only a word that fits the type. An outing stands under Outdoor activities once this and `weather` are said. */
  level?: 'everyone' | 'easy' | 'fitness' | 'experience' | 'beginners' | 'practice' | 'advanced' | null;
  included?: string[];
  notIncluded?: string[];
  /** What people should bring. It stands on their tickets too. */
  bring?: string[];
  /** What happens in bad weather. */
  weather?: 'goes_ahead' | 'may_move' | 'may_be_off' | null;
  /** In your own words, closed days too: "Tue to Sun, 11:00 am to 7:00 pm. Closed on Mondays." */
  openingHours?: string | null;
  /** Null: as usual for its type. */
  setting?: 'indoors' | 'outdoors' | 'both' | null;
  /** Made for them, not only allowed. Null: as usual for its type. */
  forChildren?: boolean | null;
  /** With its offset, such as 2027-01-10T19:30:00+05:30. */
  startsAt: string;
  /** On another day for several days on one ticket. The money leaves two days later. Left out: two days after the start. */
  endsAt?: string;
  /** Your software filled `endsAt` in, and nobody has looked at it yet. Your own page then asks whether it is right. For an end within six hours of the start. */
  endIsGuess?: boolean;
  /** When people may come in, at most a day before the start. */
  doorsAt?: string;
  /** How long a buyer has to pay. */
  holdTtlSeconds?: number;
  maxTicketsPerHold?: number;
  /** For all orders of one signed-in buyer together, at least `maxTicketsPerHold`. Left out: no limit. */
  maxTicketsPerPerson?: number;
  /** When buyers can start to buy online. Left out: when the event is published. */
  salesOpenAt?: string;
  /** Until when buyers can buy online, at most until the end of the event. Left out: until it starts. */
  salesEndAt?: string;
  /** Buyers queue for their turn instead of all choosing seats at once. */
  waitingRoom?: boolean;
  /** Left out: yes for a new event, and as it was for one that is changed. False: only people with your link find it. */
  onExplore?: boolean;
  ticketTypes: {
    name: string;
    /** In the currency's smallest unit, such as paise. */
    priceMinor: number;
    /** ISO 4217, such as INR. */
    currency: string;
    sectionIds: string[];
    /** Tickets that go on sale one batch after the other. Left out: all at one price. */
    batches?: {
      /** Buyers see it, such as Early bird. */
      name: string;
      /** Never lower than that of the batch before it. Of the last one: the `priceMinor` of its ticket type. */
      priceMinor: number;
      /** Null or left out: as soon as the one before is over. If that is still on sale at this time, it opens after it. */
      opensAt?: string | null;
      /** Every batch but the last has an end, a `quantity` or both. The last one sells the rest. */
      endsAt?: string | null;
      /** How many tickets there are at this price. All batches together: fewer than the type has places. */
      quantity?: number | null;
    }[];
  }[];
  /** Standing sections that sell fewer places than they have. */
  sectionLimits?: {
    sectionId: string;
    places: number;
  }[];
  /** The same event on more dates. Each is an event of its own with its own places and sales, and buyers see one card for all of them. */
  moreDates?: {
    startsAt: string;
    /** This and the two below, left out: as far from the start as on the first date. Null: none. */
    endsAt?: string | null;
    doorsAt?: string | null;
    salesEndAt?: string | null;
  }[];
  /** One date of a series. This event is then a ticket for all of them: it stands beside the dates to choose from, and on no list. Set places aside for it with `sectionLimits`, here and on the dates. */
  passFor?: string;
}

export interface NewHold {
  seatIds?: string[];
  generalAdmission?: {
    sectionId: string;
    quantity: number;
  }[];
  /** What these tickets cost together when your buyer chose them: at your own prices, without the booking fee, like `totalMinor` of a hold. When they cost more by now, nothing is held, and the answer is 409 `hold.price_changed` with the new total. Left out: they are held at what they cost. */
  expectedTotalMinor?: number;
  /** Only for buyers, and only counted: they had been on Explore. */
  fromExplore?: boolean;
}

export interface NewPicture {
  type: 'image/jpeg' | 'image/png' | 'image/webp';
  /** The size of the file, exactly. */
  bytes: number;
}

export interface NewVenue {
  name: string;
  city?: string;
  /** Buyers see it, and Google can show your event with it. */
  address?: string;
  coordinates?: {
    /** Google Maps copies it first. */
    latitude: number;
    longitude: number;
  };
  /** IANA, such as Asia/Kolkata. */
  timezone: string;
  sections: {
    name: string;
    kind: 'reserved' | 'general_admission';
    /** For a reserved section, front row first. */
    rows?: {
      label: string;
      seats: number;
    }[];
    /** For a standing section. */
    capacity?: number;
    placement?: {
      x: number;
      y: number;
      rotation: number;
      curveRadius?: number;
      width?: number;
      depth?: number;
    };
  }[];
  stage?: {
    label: string;
    shape: 'rectangle' | 'ellipse';
    x: number;
    y: number;
    width: number;
    depth: number;
  };
}

export interface NewVideo {
  type: 'video/mp4' | 'video/quicktime' | 'video/webm';
  /** The size of the file, exactly. */
  bytes: number;
}

export interface Order {
  id: string;
  /** What people read out to each other. */
  reference: string;
  status: 'sold' | 'refunding' | 'refunded' | 'cancelled';
  /** The payment provider would not send the money back, so it is still owed. */
  refundRefused: boolean;
  createdAt: string;
  event: {
    id: string;
    name: string;
    startsAt: string;
    /** IANA, such as Asia/Kolkata. */
    timezone: string;
    cancelled: boolean;
  };
  /** Null when nobody asked at the box office. */
  buyer: {
    name: string;
    email: string | null;
  } | null;
  /** Set when you sold it yourself, and not the store. */
  boxOffice: {
    paidBy: 'cash' | 'upi' | 'card' | 'free' | null;
  } | null;
  tickets: number;
  /** In the currency's smallest unit, such as paise. */
  totalMinor: number;
  /** What the buyer pays Kataar on top of the total when they pay through a checkout, GST included. No part of your sales. */
  bookingFeeMinor: number;
  /** ISO 4217, such as INR. */
  currency: string;
  provider: 'razorpay' | 'stripe' | null;
  venue: string;
  checkoutId: string | null;
  lines: {
    id: string;
    section: string;
    seat: {
      row: string;
      number: number;
    } | null;
    ticketType: string;
    /** In the currency's smallest unit, such as paise. */
    priceMinor: number;
    cancelled: boolean;
  }[];
  payment: {
    provider: 'razorpay' | 'stripe';
    providerPaymentId: string | null;
    /** In the currency's smallest unit, such as paise. */
    feeMinor: number;
    /** In the currency's smallest unit, such as paise. */
    gstMinor: number;
    /** In the currency's smallest unit, such as paise. */
    yoursMinor: number;
  } | null;
  refunds: {
    id: string;
    reason: 'late_payment' | 'duplicate_payment' | 'organizer_request' | 'buyer_request';
    status: 'pending' | 'succeeded' | 'failed';
    /** In the currency's smallest unit, such as paise. */
    amountMinor: number;
    /** ISO 4217, such as INR. */
    currency: string;
    providerRefundId: string | null;
    createdAt: string;
    updatedAt: string;
  }[];
}

export interface OrderRow {
  id: string;
  /** What people read out to each other. */
  reference: string;
  status: 'sold' | 'refunding' | 'refunded' | 'cancelled';
  /** The payment provider would not send the money back, so it is still owed. */
  refundRefused: boolean;
  createdAt: string;
  event: {
    id: string;
    name: string;
    startsAt: string;
    /** IANA, such as Asia/Kolkata. */
    timezone: string;
    cancelled: boolean;
  };
  /** Null when nobody asked at the box office. */
  buyer: {
    name: string;
    email: string | null;
  } | null;
  /** Set when you sold it yourself, and not the store. */
  boxOffice: {
    paidBy: 'cash' | 'upi' | 'card' | 'free' | null;
  } | null;
  tickets: number;
  /** In the currency's smallest unit, such as paise. */
  totalMinor: number;
  /** What the buyer pays Kataar on top of the total when they pay through a checkout, GST included. No part of your sales. */
  bookingFeeMinor: number;
  /** ISO 4217, such as INR. */
  currency: string;
  provider: 'razorpay' | 'stripe' | null;
}

export interface Payouts {
  now: string;
  account: {
    status: 'checking' | 'active' | 'needs_attention';
    holderName: string;
    accountLast4: string;
    changedAt: string;
  } | null;
  upcoming: {
    event: {
      id: string;
      name: string;
      startsAt: string;
      /** IANA, such as Asia/Kolkata. */
      timezone: string;
    };
    /** In the currency's smallest unit, such as paise. */
    amountMinor: number;
    payableAt: string;
    /** It waits until Kataar has settled a matter with the event. */
    stopped: boolean;
  }[];
  payouts: {
    id: string;
    status: 'pending' | 'sent' | 'paid' | 'failed';
    /** In the currency's smallest unit, such as paise. */
    amountMinor: number;
    /** ISO 4217, such as INR. */
    currency: string;
    bankReference: string | null;
    createdAt: string;
    paidAt: string | null;
    events: {
      id: string;
      name: string;
      /** In the currency's smallest unit, such as paise. */
      amountMinor: number;
    }[];
  }[];
  elsewhere: {
    /** ISO 4217, such as INR. */
    currency: string;
    /** In the currency's smallest unit, such as paise. */
    amountMinor: number;
  }[];
}

export interface Picture {
  id: string;
  width: number;
  height: number;
  /** WebP, the smallest first, and none wider than the picture you sent. */
  sizes: {
    width: number;
    url: string;
  }[];
  /** JPEG of 1200 by 630, for the preview of a shared link. */
  shareUrl: string;
}

export interface PictureFile {
  id: string;
  status: 'waiting' | 'checking' | 'ready' | 'refused';
  /** Why it was refused. After `failed` the same file may work. */
  problem: 'missing' | 'not_a_picture' | 'too_many_pixels' | 'failed' | null;
  /** Once it is `ready`. */
  picture: Picture | null;
}

export interface PictureToSend {
  id: string;
  status: 'waiting' | 'checking' | 'ready' | 'refused';
  /** Why it was refused. After `failed` the same file may work. */
  problem: 'missing' | 'not_a_picture' | 'too_many_pixels' | 'failed' | null;
  /** Once it is `ready`. */
  picture: Picture | null;
  /** Good for this one file, until `expiresAt`. */
  upload: {
    url: string;
    headers: Record<string, string>;
    expiresAt: string;
  };
}

export interface Problem {
  statusCode: number;
  /** Stable, to decide by. Only broken business rules have one, such as `hold.sold_out`. */
  code?: string;
  message: string | string[];
  details?: Record<string, unknown>;
}

/** sales - refunded - fee - gst = yours, always. */
export interface Receipt {
  /** ISO 4217, such as INR. */
  currency: string;
  /** In the currency's smallest unit, such as paise. */
  salesMinor: number;
  /** In the currency's smallest unit, such as paise. */
  refundedMinor: number;
  /** In the currency's smallest unit, such as paise. */
  feeMinor: number;
  /** In the currency's smallest unit, such as paise. */
  gstMinor: number;
  /** In the currency's smallest unit, such as paise. */
  yoursMinor: number;
}

export interface SalesReport {
  everSold: boolean;
  tickets: number;
  refundedTickets: number;
  totals: {
    /** ISO 4217, such as INR. */
    currency: string;
    /** In the currency's smallest unit, such as paise. */
    salesMinor: number;
    /** In the currency's smallest unit, such as paise. */
    refundedMinor: number;
    /** In the currency's smallest unit, such as paise. */
    feeMinor: number;
    /** In the currency's smallest unit, such as paise. */
    gstMinor: number;
    /** In the currency's smallest unit, such as paise. */
    yoursMinor: number;
    /** In the currency's smallest unit, such as paise. */
    outsideMinor: number;
  }[];
  days: {
    day: string;
    /** ISO 4217, such as INR. */
    currency: string;
    tickets: number;
    /** In the currency's smallest unit, such as paise. */
    salesMinor: number;
    /** In the currency's smallest unit, such as paise. */
    refundedMinor: number;
  }[];
  shows: {
    /** ISO 4217, such as INR. */
    currency: string;
    /** In the currency's smallest unit, such as paise. */
    salesMinor: number;
    /** In the currency's smallest unit, such as paise. */
    refundedMinor: number;
    /** In the currency's smallest unit, such as paise. */
    feeMinor: number;
    /** In the currency's smallest unit, such as paise. */
    gstMinor: number;
    /** In the currency's smallest unit, such as paise. */
    yoursMinor: number;
    tickets: number;
    event: {
      id: string;
      name: string;
      startsAt: string;
      /** IANA, such as Asia/Kolkata. */
      timezone: string;
    };
  }[];
}

export interface ShownVideo {
  id: string;
  width: number;
  height: number;
  seconds: number;
  /** MP4 with H.264 and AAC, at most 1280 by 720 or the other way up. */
  url: string;
  /** WebP of the same size, to show until somebody presses play. */
  stillUrl: string;
  /** What is said in it. Null: nobody wrote it down. */
  words: string | null;
}

export interface Till {
  day: string;
  ways: {
    /** Null: nobody said. */
    paidBy: 'cash' | 'upi' | 'card' | 'free' | null;
    /** ISO 4217, such as INR. */
    currency: string;
    /** Sold that day, whatever has become of them. */
    orders: number;
    tickets: number;
    /** In the currency's smallest unit, such as paise. */
    soldMinor: number;
    /** Given back that day, also for older orders. */
    returnedMinor: number;
  }[];
}

export interface Venue {
  id: string;
  name: string;
  city: string | null;
  address: string | null;
  coordinates: {
    /** Google Maps copies it first. */
    latitude: number;
    longitude: number;
  } | null;
  /** IANA, such as Asia/Kolkata. */
  timezone: string;
  capacity: number;
  stage: {
    label: string;
    shape: 'rectangle' | 'ellipse';
    x: number;
    y: number;
    width: number;
    depth: number;
  } | null;
  createdAt: string;
  sections: {
    id: string;
    name: string;
    kind: 'reserved' | 'general_admission';
    capacity: number;
    placement: {
      x: number;
      y: number;
      rotation: number;
      curveRadius?: number;
      width?: number;
      depth?: number;
    } | null;
    /** Front row first. None for a standing section. */
    rows: {
      label: string;
      seats: number;
    }[];
  }[];
  gates: {
    id: string;
    name: string;
    coordinates: {
      /** Google Maps copies it first. */
      latitude: number;
      longitude: number;
    } | null;
    note: string | null;
    sectionIds: string[];
  }[];
}

export interface VideoFile {
  id: string;
  status: 'waiting' | 'checking' | 'ready' | 'refused';
  /** Why it was refused: at most 60 seconds, and no more pictures than a minute of 4K has at 30 a second. After `failed` the same file may work, after `too_slow` it will not. */
  problem: 'missing' | 'not_a_video' | 'too_long' | 'too_large' | 'too_slow' | 'failed' | null;
  /** Once it is `ready`. */
  video: {
    id: string;
    width: number;
    height: number;
    seconds: number;
    /** MP4 with H.264 and AAC, at most 1280 by 720 or the other way up. */
    url: string;
    /** WebP of the same size, to show until somebody presses play. */
    stillUrl: string;
  } | null;
}

export interface VideoToSend {
  id: string;
  status: 'waiting' | 'checking' | 'ready' | 'refused';
  /** Why it was refused: at most 60 seconds, and no more pictures than a minute of 4K has at 30 a second. After `failed` the same file may work, after `too_slow` it will not. */
  problem: 'missing' | 'not_a_video' | 'too_long' | 'too_large' | 'too_slow' | 'failed' | null;
  /** Once it is `ready`. */
  video: {
    id: string;
    width: number;
    height: number;
    seconds: number;
    /** MP4 with H.264 and AAC, at most 1280 by 720 or the other way up. */
    url: string;
    /** WebP of the same size, to show until somebody presses play. */
    stillUrl: string;
  } | null;
  /** Good for this one file, until `expiresAt`. */
  upload: {
    url: string;
    headers: Record<string, string>;
    expiresAt: string;
  };
}

export interface WebhookMessage {
  /** The same for every try, so it tells a repeat from something new. */
  id: string;
  type: 'booking.confirmed' | 'booking.cancelled' | 'test';
  createdAt: string;
  data: {
    bookingId: string;
    orderId: string;
    eventId: string;
    ticketCount: number;
    /** In the currency's smallest unit, such as paise. */
    totalMinor: number;
    /** ISO 4217, such as INR. */
    currency: string;
  };
}

class Venues {
  readonly #client: Client;
  constructor(client: Client) {
    this.#client = client;
  }

  /** List your venues. */
  list(options?: RequestOptions): Promise<{
    venues: {
      id: string;
      name: string;
      city: string | null;
      address: string | null;
      /** IANA, such as Asia/Kolkata. */
      timezone: string;
      capacity: number;
      /** Whether buyers see a map, or only a list of sections. */
      hasMap: boolean;
      sections: {
        id: string;
        name: string;
        kind: 'reserved' | 'general_admission';
        capacity: number;
      }[];
    }[];
  }> {
    return this.#client.request('GET', `/v1/venues`, { ...options });
  }

  /** Add a venue with its seats. */
  create(body: NewVenue, options?: RequestOptions): Promise<Venue> {
    return this.#client.request('POST', `/v1/venues`, { body, ...options });
  }

  /** Read one venue. */
  get(id: string, options?: RequestOptions): Promise<Venue> {
    return this.#client.request('GET', `/v1/venues/${part(id)}`, { ...options });
  }

  /**
   * Change the map of a venue.
   * Places every section, or none for no map. Seats stay the same seats, so it also works while events are on sale. Buyers see it within 5 minutes.
   */
  changeMap(id: string, body: ChangedMap, options?: RequestOptions): Promise<Venue> {
    return this.#client.request('PUT', `/v1/venues/${part(id)}/map`, { body, ...options });
  }

  /**
   * Change the address, the point on the map and the gates of a venue.
   * All of it is replaced, also while events there are on sale. A ticket shows the gate of its section at once.
   */
  changePlace(id: string, body: ChangedPlace, options?: RequestOptions): Promise<Venue> {
    return this.#client.request('PUT', `/v1/venues/${part(id)}/place`, { body, ...options });
  }
}

class Pictures {
  readonly #client: Client;
  constructor(client: Client) {
    this.#client = client;
  }

  /**
   * Get an address to send a picture to.
   * Then send the file itself to `upload.url` with PUT and the headers of `upload`, say that it is sent, and read it until it is `ready`. A picture that no event shows is deleted after a day.
   */
  create(body: NewPicture, options?: RequestOptions): Promise<PictureToSend> {
    return this.#client.request('POST', `/v1/pictures`, { body, ...options });
  }

  /** Say that the file is sent, so that we check it. */
  sent(id: string, options?: RequestOptions): Promise<PictureFile> {
    return this.#client.request('POST', `/v1/pictures/${part(id)}/sent`, { ...options });
  }

  /** Read whether a picture is ready. */
  get(id: string, options?: RequestOptions): Promise<PictureFile> {
    return this.#client.request('GET', `/v1/pictures/${part(id)}`, { ...options });
  }
}

class Videos {
  readonly #client: Client;
  constructor(client: Client) {
    this.#client = client;
  }

  /**
   * Get an address to send a video to.
   * As with a picture: send the file, say that it is sent, and read it until it is `ready`, which takes up to some minutes. Answers 503 `media.videos_off` where videos are switched off. A video that nothing shows is deleted after a day.
   */
  create(body: NewVideo, options?: RequestOptions): Promise<VideoToSend> {
    return this.#client.request('POST', `/v1/videos`, { body, ...options });
  }

  /** Say that the file is sent, so that we prepare it. */
  sent(id: string, options?: RequestOptions): Promise<VideoFile> {
    return this.#client.request('POST', `/v1/videos/${part(id)}/sent`, { ...options });
  }

  /** Read whether a video is ready. */
  get(id: string, options?: RequestOptions): Promise<VideoFile> {
    return this.#client.request('GET', `/v1/videos/${part(id)}`, { ...options });
  }
}

class Events {
  readonly #client: Client;
  constructor(client: Client) {
    this.#client = client;
  }

  /** List your events and how they sell. */
  list(query: {
    limit?: number;
    cursor?: string;
    when?: 'upcoming' | 'draft' | 'over';
    /** One row for all dates of a series that are on this list. Left out: one for each date. */
    group?: 'series';
  } = {}, options?: RequestOptions): Promise<{
    now: string;
    shows: EventRow[];
    /** Send it back as `cursor` for the next page. Null on the last one. */
    nextCursor: string | null;
  }> {
    return this.#client.request('GET', `/v1/events`, { query, ...options });
  }

  /** Create a draft event. */
  create(body: NewEvent, options?: RequestOptions): Promise<Event> {
    return this.#client.request('POST', `/v1/events`, { body, ...options });
  }

  /** List the names of your published events, to choose one. */
  names(options?: RequestOptions): Promise<{
    /** At most 500: what is coming first, soonest first, then what is over, latest first. */
    shows: {
      id: string;
      name: string;
      startsAt: string;
      /** IANA, such as Asia/Kolkata. */
      timezone: string;
    }[];
  }> {
    return this.#client.request('GET', `/v1/events/names`, { ...options });
  }

  /** Read one event as it is set up. */
  get(id: string, options?: RequestOptions): Promise<Event> {
    return this.#client.request('GET', `/v1/events/${part(id)}`, { ...options });
  }

  /**
   * Replace a draft.
   * What is left out is taken back, except what `PUT /v1/events/{id}/visit` takes: that stays as it is, and null takes it back.
   */
  change(id: string, body: ChangedEvent, query: {
    /** The same for every date of its series that is still to come and that it fits. Left out: this one alone. */
    dates?: 'coming';
  } = {}, options?: RequestOptions): Promise<Event> {
    return this.#client.request('PUT', `/v1/events/${part(id)}`, { body, query, ...options });
  }

  /**
   * Delete a draft.
   * For good, and only what was never on sale. Of a series, this date alone.
   */
  delete(id: string, options?: RequestOptions): Promise<void> {
    return this.#client.request('DELETE', `/v1/events/${part(id)}`, { ...options });
  }

  /**
   * List all dates of an event and how each sells.
   * Drafts and passes too. An event with one date is the only one on its list.
   */
  dates(id: string, options?: RequestOptions): Promise<{
    now: string;
    shows: EventRow[];
  }> {
    return this.#client.request('GET', `/v1/events/${part(id)}/dates`, { ...options });
  }

  /**
   * Put the same event on more dates.
   * As drafts, with its details, sections and prices. An event with one date becomes a series.
   */
  addDates(id: string, body: {
    dates: {
      startsAt: string;
      /** This and the two below, left out: as far from the start as on the first date. Null: none. */
      endsAt?: string | null;
      doorsAt?: string | null;
      salesEndAt?: string | null;
    }[];
  }, options?: RequestOptions): Promise<{
    seriesId: string;
    /** Drafts, by when they start. */
    added: {
      id: string;
      startsAt: string;
    }[];
  }> {
    return this.#client.request('POST', `/v1/events/${part(id)}/dates`, { body, ...options });
  }

  /**
   * Put a draft on sale.
   * From then on its seats and prices are fixed.
   */
  publish(id: string, body: {
    /** The `version` you read. When the event has changed since, the answer is 409. Left out: whatever is there now. */
    version?: string;
  }, query: {
    /** The same for every date of its series that is still to come and that it fits. Left out: this one alone. */
    dates?: 'coming';
  } = {}, options?: RequestOptions): Promise<Event> {
    return this.#client.request('POST', `/v1/events/${part(id)}/publish`, { body, query, ...options });
  }

  /** Stop selling. */
  close(id: string, query: {
    /** The same for every date of its series that is still to come and that it fits. Left out: this one alone. */
    dates?: 'coming';
  } = {}, options?: RequestOptions): Promise<Event> {
    return this.#client.request('POST', `/v1/events/${part(id)}/close`, { query, ...options });
  }

  /** Sell again. */
  reopen(id: string, query: {
    /** The same for every date of its series that is still to come and that it fits. Left out: this one alone. */
    dates?: 'coming';
  } = {}, options?: RequestOptions): Promise<Event> {
    return this.#client.request('POST', `/v1/events/${part(id)}/reopen`, { query, ...options });
  }

  /**
   * Change when sales open, and whether buyers queue.
   * Until sales have opened. To stop sales that are open, close them.
   */
  changeOpening(id: string, body: {
    /** Null: at once. */
    salesOpenAt: string | null;
    waitingRoom: boolean;
  }, query: {
    /** The same for every date of its series that is still to come and that it fits. Left out: this one alone. */
    dates?: 'coming';
  } = {}, options?: RequestOptions): Promise<Event> {
    return this.#client.request('PUT', `/v1/events/${part(id)}/opening`, { body, query, ...options });
  }

  /**
   * Change the batches of a ticket, also while on sale.
   * Send all batches of the ticket. What of each can change is its `mayChange` in the figures: of one on sale the number of tickets and the end, of one to come everything. More can be added before the last one, and the price of the ticket is that of the last.
   */
  changeBatches(id: string, body: {
    /** The name of the ticket. It has to have batches already. */
    ticketType: string;
    /** All batches of the ticket, in the order they sell. What of each can change is its `mayChange` in the figures of the event. */
    batches: {
      /** Buyers see it, such as Early bird. */
      name: string;
      /** Never lower than that of the batch before it. Of the last one: the `priceMinor` of its ticket type. */
      priceMinor: number;
      /** Null or left out: as soon as the one before is over. If that is still on sale at this time, it opens after it. */
      opensAt?: string | null;
      /** Every batch but the last has an end, a `quantity` or both. The last one sells the rest. */
      endsAt?: string | null;
      /** How many tickets there are at this price. All batches together: fewer than the type has places. */
      quantity?: number | null;
      /** Ends a batch that is on sale at this moment, whatever `endsAt` says. Whoever is paying keeps its price. */
      endsNow?: boolean;
    }[];
    /** The `version` you read. When the event has changed since, the answer is 409. Left out: whatever is there now. */
    version?: string;
  }, options?: RequestOptions): Promise<Event> {
    return this.#client.request('PUT', `/v1/events/${part(id)}/batches`, { body, ...options });
  }

  /**
   * Say when an event ends, also while on sale.
   * Once: for an event that does not say it, or whose end was only a guess (`endIsGuess`). Send the same end to say that it is right.
   */
  changeEnd(id: string, body: {
    endsAt: string;
  }, query: {
    /** The same for every date of its series that is still to come and that it fits. Left out: this one alone. */
    dates?: 'coming';
  } = {}, options?: RequestOptions): Promise<Event> {
    return this.#client.request('PUT', `/v1/events/${part(id)}/end`, { body, query, ...options });
  }

  /**
   * Change what an event is, also while on sale.
   * Send `type`, or `suggestedType` when none fits. The category follows from it.
   */
  changeType(id: string, body: {
    type?: EventType;
    /** What you call it when no `type` fits. Buyers do not see it, and Kataar makes new types from it. */
    suggestedType?: string;
  }, query: {
    /** The same for every date of its series that is still to come and that it fits. Left out: this one alone. */
    dates?: 'coming';
  } = {}, options?: RequestOptions): Promise<Event> {
    return this.#client.request('PUT', `/v1/events/${part(id)}/type`, { body, query, ...options });
  }

  /** Change the description, also while on sale. */
  describe(id: string, body: {
    description: string | null;
  }, query: {
    /** The same for every date of its series that is still to come and that it fits. Left out: this one alone. */
    dates?: 'coming';
  } = {}, options?: RequestOptions): Promise<Event> {
    return this.#client.request('PUT', `/v1/events/${part(id)}/description`, { body, query, ...options });
  }

  /**
   * Change the poster, also while on sale.
   * With a picture that is `ready`. Buyers see it within a minute, and the one before is deleted an hour later unless another event shows it.
   */
  changePoster(id: string, body: {
    /** Null: we draw a poster again. */
    pictureId: string | null;
  }, query: {
    /** The same for every date of its series that is still to come and that it fits. Left out: this one alone. */
    dates?: 'coming';
  } = {}, options?: RequestOptions): Promise<Event> {
    return this.#client.request('PUT', `/v1/events/${part(id)}/poster`, { body, query, ...options });
  }

  /**
   * Change the video, also while on sale.
   * With a video that is `ready`. The one before is deleted an hour later unless another event shows it.
   */
  changeVideo(id: string, body: {
    /** Null takes it off. */
    videoId: string | null;
    /** What is said in it. Buyers read it under the video. */
    words: string | null;
  }, query: {
    /** The same for every date of its series that is still to come and that it fits. Left out: this one alone. */
    dates?: 'coming';
  } = {}, options?: RequestOptions): Promise<Event> {
    return this.#client.request('PUT', `/v1/events/${part(id)}/video`, { body, query, ...options });
  }

  /**
   * Change who is on stage and who pays for it, also while on sale.
   * Send both lists whole: whoever is not in them is gone. Send the `id` of each entry back, and it stays the same one under another name.
   */
  changePeople(id: string, body: {
    /** Who is on stage, in the order of the bill. Buyers find the event by these names. You need their permission to use name and picture. */
    performers: {
      /** Of an entry that the event has already, so that it stays the same one under another name. */
      id?: string;
      name: string;
      role?: string | null;
      /** A picture that is `ready`. Null: none. Left out: as it is. */
      pictureId?: string | null;
    }[];
    /** Who pays for it. They stand at the end of the page. */
    sponsors: {
      /** Of an entry that the event has already, so that it stays the same one under another name. */
      id?: string;
      name: string;
      role?: string | null;
      /** A picture that is `ready`. Null: none. Left out: as it is. */
      pictureId?: string | null;
      link?: string | null;
    }[];
    /** The `version` you read. When the event has changed since, the answer is 409. Left out: whatever is there now. */
    version?: string;
  }, query: {
    /** The same for every date of its series that is still to come and that it fits. Left out: this one alone. */
    dates?: 'coming';
  } = {}, options?: RequestOptions): Promise<Event> {
    return this.#client.request('PUT', `/v1/events/${part(id)}/people`, { body, query, ...options });
  }

  /**
   * Show an event on Explore or not, also while on sale.
   * Its page and its link stay as they are.
   */
  changeExplore(id: string, body: {
    onExplore: boolean;
  }, query: {
    /** The same for every date of its series that is still to come and that it fits. Left out: this one alone. */
    dates?: 'coming';
  } = {}, options?: RequestOptions): Promise<Event> {
    return this.#client.request('PUT', `/v1/events/${part(id)}/explore`, { body, query, ...options });
  }

  /** Where people find an event on Explore. */
  onExplore(id: string, options?: RequestOptions): Promise<{
    /** Null while Explore does not show it. `explore` of the event says why. */
    place: {
      city: string | null;
      /** The shelf on the city's page that it stands on, or comes closest to. Null: it fits no shelf at the moment. */
      top: {
        shelf: 'weekend' | 'picked' | 'affordable' | 'for_children' | 'next_weekend' | 'fresh' | 'festivals' | 'outdoors' | 'in_language';
        miss: {
          why: 'few_events';
          /** On sale in this city. */
          events: number;
        } | {
          why: 'sold_out';
        } | {
          why: 'missing';
          parts: ('poster' | 'about' | 'address')[];
        } | {
          why: 'yours';
          events: {
            id: string;
            name: string;
          }[];
        } | {
          why: 'full';
          /** Others that start earlier. */
          events: number;
        } | {
          why: 'short';
        } | null;
      } | null;
    } | null;
  }> {
    return this.#client.request('GET', `/v1/events/${part(id)}/explore`, { ...options });
  }

  /**
   * Change the youngest age, the languages and the terms, also while on sale.
   * People who already have tickets are not told, so tell them when it matters to them.
   */
  changeRules(id: string, body: {
    /** Null: all ages. */
    minAge: number | null;
    /** Somebody has said that everybody may come. Left out, with no age: as it was. */
    allAges?: boolean;
    languages: ('en' | 'hi' | 'as' | 'bho' | 'bn' | 'gu' | 'kn' | 'kok' | 'ks' | 'ml' | 'mr' | 'ne' | 'or' | 'pa' | 'sa' | 'sd' | 'ta' | 'te' | 'ur')[];
    terms: string | null;
  }, query: {
    /** The same for every date of its series that is still to come and that it fits. Left out: this one alone. */
    dates?: 'coming';
  } = {}, options?: RequestOptions): Promise<Event> {
    return this.#client.request('PUT', `/v1/events/${part(id)}/rules`, { body, query, ...options });
  }

  /**
   * Say how hard an event is, what is included, what to bring and what happens in bad weather, or when it is open, also while on sale.
   * People who already have tickets are not told, so tell them when it matters to them.
   */
  changeVisit(id: string, body: {
    /** How hard it is. `everyone`, `easy`, `fitness` and `experience` are for outings, the other three for classes; buyers read only a word that fits the type. An outing stands under Outdoor activities once this and `weather` are said. */
    level?: 'everyone' | 'easy' | 'fitness' | 'experience' | 'beginners' | 'practice' | 'advanced' | null;
    included?: string[];
    notIncluded?: string[];
    /** What people should bring. It stands on their tickets too. */
    bring?: string[];
    /** What happens in bad weather. */
    weather?: 'goes_ahead' | 'may_move' | 'may_be_off' | null;
    /** In your own words, closed days too: "Tue to Sun, 11:00 am to 7:00 pm. Closed on Mondays." */
    openingHours?: string | null;
    /** Null: as usual for its type. */
    setting?: 'indoors' | 'outdoors' | 'both' | null;
    /** Made for them, not only allowed. Null: as usual for its type. */
    forChildren?: boolean | null;
  }, query: {
    /** The same for every date of its series that is still to come and that it fits. Left out: this one alone. */
    dates?: 'coming';
  } = {}, options?: RequestOptions): Promise<Event> {
    return this.#client.request('PUT', `/v1/events/${part(id)}/visit`, { body, query, ...options });
  }

  /** How one event sells, section by section. */
  sales(id: string, options?: RequestOptions): Promise<{
    now: string;
    performers: {
      /** Stays when you send it back with the list. */
      id: string;
      name: string;
      role: string | null;
      /** Null: we draw one. */
      picture: Picture | null;
    }[];
    sponsors: {
      /** Stays when you send it back with the list. */
      id: string;
      name: string;
      role: string | null;
      /** Null: we draw one. */
      picture: Picture | null;
      link: string | null;
    }[];
    show: EventRow;
    doorsAt: string | null;
    endIsGuess: boolean;
    description: string | null;
    category: 'music' | 'nightlife' | 'comedy' | 'theatre' | 'dance' | 'sports' | 'outdoors' | 'festival' | 'workshop' | 'food' | 'talk' | 'exhibition' | 'other';
    type: EventType | null;
    suggestedType: string | null;
    minAge: number | null;
    allAges: boolean;
    languages: ('en' | 'hi' | 'as' | 'bho' | 'bn' | 'gu' | 'kn' | 'kok' | 'ks' | 'ml' | 'mr' | 'ne' | 'or' | 'pa' | 'sa' | 'sd' | 'ta' | 'te' | 'ur')[];
    terms: string | null;
    level: 'everyone' | 'easy' | 'fitness' | 'experience' | 'beginners' | 'practice' | 'advanced' | null;
    included: string[];
    notIncluded: string[];
    bring: string[];
    weather: 'goes_ahead' | 'may_move' | 'may_be_off' | null;
    openingHours: string | null;
    /** Null: nobody said. */
    setting: 'indoors' | 'outdoors' | 'both' | null;
    /** Null: nobody said. */
    forChildren: boolean | null;
    holdTtlSeconds: number;
    maxTicketsPerHold: number;
    maxTicketsPerPerson: number | null;
    sections: {
      capacity: number;
      sold: number;
      held: number;
      available: number;
      id: string;
      name: string;
      kind: 'reserved' | 'general_admission';
      ticketType: string;
      /** In the currency's smallest unit, such as paise. */
      priceMinor: number;
      /** ISO 4217, such as INR. */
      currency: string;
    }[];
    /** In the order they sell. None for a ticket with one price. */
    batches: {
      id: string;
      ticketTypeId: string;
      ticketType: string;
      name: string;
      /** In the currency's smallest unit, such as paise. */
      priceMinor: number;
      /** ISO 4217, such as INR. */
      currency: string;
      opensAt: string | null;
      endsAt: string | null;
      quantity: number | null;
      soldOut: boolean;
      /** Also those that were refunded: nobody else can have them at this price. */
      sold: number;
      held: number;
      /** On an event that is on sale. nothing: it is over, or it is the last one and on sale. quantity_and_end: buyers can have it now or already do, so its name, price and opening stay. times: it has not opened online, but it or one behind it has to stay, because somebody has tickets or that one is over. So its name, price, number and place in the list stay. all: nobody has any. */
      mayChange: 'nothing' | 'quantity_and_end' | 'times' | 'all';
    }[];
    place: {
      venueId: string;
      city: string | null;
      address: string | null;
    };
    /** Of the tickets sold, those whose buyers had been on Explore first. */
    fromExplore: number;
    /** How many people want to hear when places of the sold out event come back, rounded down to a multiple of 5. 0: fewer than 5. */
    waiting: number;
    money: Receipt | null;
  }> {
    return this.#client.request('GET', `/v1/events/${part(id)}/sales`, { ...options });
  }

  /**
   * Whom cancelling an event concerns, and how far its refunds are.
   * To cancel it, someone on the team signs in: an API key cannot, because it sends back all the money and cannot be undone.
   */
  cancellation(id: string, options?: RequestOptions): Promise<{
    /** When it was called off, for good. It is `closed` too. Null: it goes ahead. */
    cancelledAt: string | null;
    /** With an account, and with tickets that still stand. */
    people: number;
    /** With a pass for the whole series. Cancelling one date refunds none of them. */
    passHolders: number;
    /** The pass that has to be cancelled first, because this is the last date of its series that is not cancelled. */
    passFirst: string | null;
    /** Paid orders, one each. */
    refunds: {
      total: number;
      refunded: number;
      underway: number;
      /** The payment provider would not send it. Try `refunds.retry` for one, or `events.retryRefunds` for all. */
      refused: number;
    };
    /** Paid outside Kataar, so only you can give the money back. */
    outside: {
      count: number;
      /** In the currency's smallest unit, such as paise. */
      totalMinor: number;
      currency: string | null;
      /** The first hundred. */
      orders: {
        id: string;
        reference: string;
        createdAt: string;
        tickets: number;
        /** In the currency's smallest unit, such as paise. */
        totalMinor: number;
      }[];
    };
  }> {
    return this.#client.request('GET', `/v1/events/${part(id)}/cancellation`, { ...options });
  }

  /**
   * Try every refused refund of an event again.
   * In the background, one after the other. Asking twice sends each once.
   */
  retryRefunds(id: string, options?: RequestOptions): Promise<{
    /** How many were refused, and are tried again. */
    refunds: number;
  }> {
    return this.#client.request('POST', `/v1/events/${part(id)}/refunds/retry`, { ...options });
  }

  /** The waiting room of an event, in numbers. */
  queue(eventId: string, options?: RequestOptions): Promise<{
    /** Someone who joins again, after their turn, counts again. */
    joined: number;
    /** Joined, and not called yet. */
    waiting: number;
    letIn: number;
    /** Let in, and choosing seats at this moment. */
    choosing: number;
  }> {
    return this.#client.request('GET', `/v1/events/${part(eventId)}/room`, { ...options });
  }

  /** How fair a sale was: tickets for each buyer, the check for bots, and waiting times. */
  fairness(id: string, options?: RequestOptions): Promise<{
    /** How many buyers have 1 ticket, 2 tickets, and so on. Without the box office and sales with an API key. */
    byTickets: {
      tickets: number;
      buyers: number;
    }[];
    /** People at the browser check, to about one in a hundred. Null when nobody was asked, and 90 days after the last one was. */
    check: {
      asked: number;
      through: number;
      /** Let in without, because the check did not answer. */
      unchecked: number;
    } | null;
    /** Everyone of the draw who has come in, by whole minutes since sales opened. Null until the first one has, and 90 days after the event. */
    waits: {
      minutes: number;
      people: number;
    }[] | null;
  }> {
    return this.#client.request('GET', `/v1/events/${part(id)}/fairness`, { ...options });
  }

  /** Places left in each section. */
  availability(eventId: string, options?: RequestOptions): Promise<{
    eventId: string;
    sections: {
      sectionId: string;
      kind: 'reserved' | 'general_admission';
      capacity: number;
      available: number;
    }[];
  }> {
    return this.#client.request('GET', `/v1/events/${part(eventId)}/availability`, { ...options });
  }

  /** Every seat of a section and whether it is free. */
  seats(eventId: string, query: {
    sectionId: string;
  }, options?: RequestOptions): Promise<{
    seats: {
      seatId: string;
      rowLabel: string;
      seatNumber: number;
      available: boolean;
    }[];
  }> {
    return this.#client.request('GET', `/v1/events/${part(eventId)}/seats`, { query, ...options });
  }
}

class Greetings {
  readonly #client: Client;
  constructor(client: Client) {
    this.#client = client;
  }

  /** List the greetings of performers for an event. */
  list(id: string, options?: RequestOptions): Promise<{
    greetings: Greeting[];
  }> {
    return this.#client.request('GET', `/v1/events/${part(id)}/greetings`, { ...options });
  }

  /**
   * Make a link through which a performer sends a video.
   * They need no account. Buyers see the video only after you said so with `greetings.change`.
   */
  ask(id: string, body: {
    /** One of the `performers` of the event. Buyers read their name beside the video, and whoever leaves the list takes the greeting along. */
    performerId: string;
  }, options?: RequestOptions): Promise<GreetingToSend> {
    return this.#client.request('POST', `/v1/events/${part(id)}/greetings`, { body, ...options });
  }

  /** Show a greeting to buyers, or not. */
  change(id: string, body: {
    /** Whether buyers see it. */
    shown: boolean;
    /** On every date of the series, and not only on the one it was asked for. */
    onAllDates: boolean;
    /** What is said in it. Buyers read it under the video. */
    words: string | null;
  }, options?: RequestOptions): Promise<Greeting> {
    return this.#client.request('PUT', `/v1/greetings/${part(id)}`, { body, ...options });
  }

  /** Take a link back, or delete a greeting. */
  remove(id: string, options?: RequestOptions): Promise<void> {
    return this.#client.request('DELETE', `/v1/greetings/${part(id)}`, { ...options });
  }
}

class Holds {
  readonly #client: Client;
  constructor(client: Client) {
    this.#client = client;
  }

  /**
   * Hold seats or places for a buyer.
   * All of them or none. They are free again when the hold expires.
   */
  place(eventId: string, body: NewHold, options?: RequestOptions): Promise<Hold> {
    return this.#client.request('POST', `/v1/events/${part(eventId)}/holds`, { body, ...options });
  }

  /**
   * Sell a hold outside of Kataar.
   * For the box office and free tickets: you took the money yourself. To have Kataar take it, start a checkout instead. Sent again, it sells nothing twice and answers the order as it was made.
   */
  confirm(id: string, body?: BoxOfficeSale, options?: RequestOptions): Promise<Booking> {
    return this.#client.request('POST', `/v1/holds/${part(id)}/confirm`, { body, ...options });
  }

  /** Give a hold back. */
  release(id: string, options?: RequestOptions): Promise<void> {
    return this.#client.request('DELETE', `/v1/holds/${part(id)}`, { ...options });
  }
}

class Checkouts {
  readonly #client: Client;
  constructor(client: Client) {
    this.#client = client;
  }

  /**
   * Take payment for a hold.
   * Answers 201 with a new checkout, or 200 with the one this hold already has.
   */
  start(holdId: string, body: {
    provider: 'razorpay' | 'stripe';
  }, options?: RequestOptions): Promise<Checkout> {
    return this.#client.request('POST', `/v1/holds/${part(holdId)}/checkout`, { body, ...options });
  }

  /** Read one checkout. */
  get(id: string, options?: RequestOptions): Promise<Checkout> {
    return this.#client.request('GET', `/v1/checkouts/${part(id)}`, { ...options });
  }

  /**
   * Refund a whole order.
   * The tickets stop working at once. The money arrives when the payment provider pays it out.
   */
  refund(id: string, options?: RequestOptions): Promise<Checkout> {
    return this.#client.request('POST', `/v1/checkouts/${part(id)}/refund`, { ...options });
  }
}

class Refunds {
  readonly #client: Client;
  constructor(client: Client) {
    this.#client = client;
  }

  /** Try a refused refund again. */
  retry(id: string, options?: RequestOptions): Promise<Checkout> {
    return this.#client.request('POST', `/v1/refunds/${part(id)}/retry`, { ...options });
  }
}

class Orders {
  readonly #client: Client;
  constructor(client: Client) {
    this.#client = client;
  }

  /** List orders, newest first. */
  list(query: {
    limit?: number;
    cursor?: string;
    /** Placed at this moment or later, with its offset, such as 2027-01-10T00:00:00+05:30. */
    from?: string;
    /** Placed before this moment. */
    to?: string;
    eventId?: string;
    status?: 'sold' | 'refunding' | 'refunded' | 'cancelled';
    /** Only orders whose money the payment provider would not send back. */
    refundRefused?: 'true' | 'false';
    /** Part of the buyer's email address, or the order's reference. */
    q?: string;
  } = {}, options?: RequestOptions): Promise<{
    orders: OrderRow[];
    /** Send it back as `cursor` for the next page. Null on the last one. */
    nextCursor: string | null;
  }> {
    return this.#client.request('GET', `/v1/orders`, { query, ...options });
  }

  /**
   * Cancel an order that was not paid through Kataar.
   * A sale at the box office, or free tickets. Its places are on sale again, and you give the money back yourself. An order paid through Kataar is refunded instead.
   */
  cancel(id: string, options?: RequestOptions): Promise<void> {
    return this.#client.request('POST', `/v1/orders/${part(id)}/cancel`, { ...options });
  }

  /** Read one order with its buyer and tickets. */
  get(id: string, options?: RequestOptions): Promise<Order> {
    return this.#client.request('GET', `/v1/orders/${part(id)}`, { ...options });
  }
}

class Money {
  readonly #client: Client;
  constructor(client: Client) {
    this.#client = client;
  }

  /** What you earned, in all and per event. */
  earned(options?: RequestOptions): Promise<{
    totals: {
      /** ISO 4217, such as INR. */
      currency: string;
      /** In the currency's smallest unit, such as paise. */
      salesMinor: number;
      /** In the currency's smallest unit, such as paise. */
      refundedMinor: number;
      /** In the currency's smallest unit, such as paise. */
      feeMinor: number;
      /** In the currency's smallest unit, such as paise. */
      gstMinor: number;
      /** In the currency's smallest unit, such as paise. */
      yoursMinor: number;
      /** In the currency's smallest unit, such as paise. */
      owedToBuyersMinor: number;
      /** In the currency's smallest unit, such as paise. */
      outsideMinor: number;
    }[];
    shows: {
      /** ISO 4217, such as INR. */
      currency: string;
      /** In the currency's smallest unit, such as paise. */
      salesMinor: number;
      /** In the currency's smallest unit, such as paise. */
      refundedMinor: number;
      /** In the currency's smallest unit, such as paise. */
      feeMinor: number;
      /** In the currency's smallest unit, such as paise. */
      gstMinor: number;
      /** In the currency's smallest unit, such as paise. */
      yoursMinor: number;
      event: {
        id: string;
        name: string;
        startsAt: string;
        /** IANA, such as Asia/Kolkata. */
        timezone: string;
      };
    }[];
  }> {
    return this.#client.request('GET', `/v1/money`, { ...options });
  }

  /** What was paid to your bank, and what comes next. */
  payouts(options?: RequestOptions): Promise<Payouts> {
    return this.#client.request('GET', `/v1/payouts`, { ...options });
  }
}

class Reports {
  readonly #client: Client;
  constructor(client: Client) {
    this.#client = client;
  }

  /** Sales by day and by event. */
  sales(query: {
    /** A day in India, included. */
    from: string;
    /** A day in India, included. At most a year after `from`. */
    to: string;
    eventId?: string;
  }, options?: RequestOptions): Promise<SalesReport> {
    return this.#client.request('GET', `/v1/reports/sales`, { query, ...options });
  }

  /** What was sold at the box office on one day, by the way it was paid. */
  till(query: {
    /** In India. Left out: today. */
    day?: string;
    eventId?: string;
  } = {}, options?: RequestOptions): Promise<Till> {
    return this.#client.request('GET', `/v1/reports/till`, { query, ...options });
  }

  /** Every order of a period as CSV. */
  ordersFile(query: {
    /** A day in India, included. */
    from: string;
    /** A day in India, included. At most a year after `from`. */
    to: string;
    eventId?: string;
  }, options?: RequestOptions): Promise<string> {
    return this.#client.request('GET', `/v1/reports/orders.csv`, { query, ...options });
  }
}

/** Your organization's side of Kataar. */
export class Kataar {
  readonly venues: Venues;
  readonly pictures: Pictures;
  readonly videos: Videos;
  readonly events: Events;
  readonly greetings: Greetings;
  readonly holds: Holds;
  readonly checkouts: Checkouts;
  readonly refunds: Refunds;
  readonly orders: Orders;
  readonly money: Money;
  readonly reports: Reports;

  constructor(options: KataarOptions) {
    const client = new Client(options);
    this.venues = new Venues(client);
    this.pictures = new Pictures(client);
    this.videos = new Videos(client);
    this.events = new Events(client);
    this.greetings = new Greetings(client);
    this.holds = new Holds(client);
    this.checkouts = new Checkouts(client);
    this.refunds = new Refunds(client);
    this.orders = new Orders(client);
    this.money = new Money(client);
    this.reports = new Reports(client);
  }
}
