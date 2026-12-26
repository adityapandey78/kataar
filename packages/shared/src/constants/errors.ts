/** A code never changes once it is out: programs of organizers and the website read it. */
export const ACCOUNT_ERROR = {
  /** Nobody can sign in or out, or change an account, for a moment. */
  UNAVAILABLE: 'auth.unavailable',
} as const;

export const BATCH_ERROR = {
  AFTER_SALES: 'batch.after_sales',
  ALREADY_OPEN: 'batch.already_open',
  ALREADY_SOLD: 'batch.already_sold',
  CANNOT_FOLLOW: 'batch.cannot_follow',
  DUPLICATE_NAME: 'batch.duplicate_name',
  END_HAS_PASSED: 'batch.end_has_passed',
  ENDS_BEFORE_SALES: 'batch.ends_before_sales',
  FEWER_THAN_TAKEN: 'batch.fewer_than_taken',
  INVALID_PRICE: 'batch.invalid_price',
  LAST_ENDS: 'batch.last_ends',
  LAST_HAS_NUMBER: 'batch.last_has_number',
  LAST_PRICE: 'batch.last_price',
  NEVER_OVER: 'batch.never_over',
  NOT_ON_SALE: 'batch.not_on_sale',
  ONE_PRICE: 'batch.one_price',
  OUT_OF_ORDER: 'batch.out_of_order',
  OVER_BEFORE_IT_OPENS: 'batch.over_before_it_opens',
  PRICE_FALLS: 'batch.price_falls',
  TOO_MANY: 'batch.too_many',
  UNKNOWN_TICKET_TYPE: 'batch.unknown_ticket_type',
} as const;

export const BUSY_ERROR = {
  REPORTS: 'busy.reports',
  RETRY: 'busy.retry',
  TOO_MANY: 'busy.too_many',
} as const;

export const CHECK_ERROR = {
  NO_PROFILE: 'check.no_profile',
} as const;

export const CHECKOUT_ERROR = {
  EXISTS: 'checkout.exists',
  NOT_REFUNDABLE: 'checkout.not_refundable',
  NOTHING_TO_PAY: 'checkout.nothing_to_pay',
} as const;

export const DISCOVER_ERROR = {
  INVALID_CURSOR: 'discover.invalid_cursor',
} as const;

export const EVENT_ERROR = {
  AGE_AND_ALL_AGES: 'event.age_and_all_ages',
  CANCEL_NEEDS_PERSON: 'event.cancel_needs_person',
  CANCELLED: 'event.cancelled',
  CHANGED: 'event.changed',
  DUPLICATE_TICKET_TYPE: 'event.duplicate_ticket_type',
  END_IS_SAID: 'event.end_is_said',
  ENDS_BEFORE_START: 'event.ends_before_start',
  GUESS_TOO_LONG: 'event.guess_too_long',
  HAS_STARTED: 'event.has_started',
  INVALID_CURRENCY: 'event.invalid_currency',
  INVALID_DOORS: 'event.invalid_doors',
  INVALID_HOLD_TTL: 'event.invalid_hold_ttl',
  INVALID_MAX_TICKETS: 'event.invalid_max_tickets',
  INVALID_PERSON_LIMIT: 'event.invalid_person_limit',
  INVALID_PRICE: 'event.invalid_price',
  LIMIT_NOT_STANDING: 'event.limit_not_standing',
  LIMIT_TOO_HIGH: 'event.limit_too_high',
  MIXED_CURRENCIES: 'event.mixed_currencies',
  MOVE_NEEDS_PERSON: 'event.move_needs_person',
  MOVED_TOO_OFTEN: 'event.moved_too_often',
  MOVED_TOO_SOON: 'event.moved_too_soon',
  NAME_TWICE: 'event.name_twice',
  NO_TICKET_TYPES: 'event.no_ticket_types',
  NOT_DRAFT: 'event.not_draft',
  NOT_PUBLISHED: 'event.not_published',
  ORGANIZER_IS_PICKED: 'event.organizer_is_picked',
  OTHER_STOPPED: 'event.other_stopped',
  OVER: 'event.over',
  SALES_END_AFTER_EVENT: 'event.sales_end_after_event',
  SALES_END_BEFORE_OPENING: 'event.sales_end_before_opening',
  SALES_END_IN_PAST: 'event.sales_end_in_past',
  SALES_OPEN_AFTER_START: 'event.sales_open_after_start',
  SALES_OPEN_IN_PAST: 'event.sales_open_in_past',
  SALES_OPENED: 'event.sales_opened',
  SAME_START: 'event.same_start',
  SECTION_ASSIGNED_TWICE: 'event.section_assigned_twice',
  SECTION_LIMITED_TWICE: 'event.section_limited_twice',
  SECTION_UNASSIGNED: 'event.section_unassigned',
  STARTS_IN_PAST: 'event.starts_in_past',
  STOPPED: 'event.stopped',
  TICKET_TYPE_WITHOUT_SECTIONS: 'event.ticket_type_without_sections',
  TOO_LONG: 'event.too_long',
  TYPE_AND_SUGGESTION: 'event.type_and_suggestion',
  UNKNOWN_SECTION: 'event.unknown_section',
  WAS_ON_SALE: 'event.was_on_sale',
  WRONG_CATEGORY: 'event.wrong_category',
} as const;

export const FILE_ERROR = {
  NOT_SENT: 'file.not_sent',
  SLOW: 'file.slow',
} as const;

export const GREETING_ERROR = {
  EVENT_OFF: 'greeting.event_off',
  EVENT_OVER: 'greeting.event_over',
  LINK_EXPIRED: 'greeting.link_expired',
  LINK_USED: 'greeting.link_used',
  NOT_ON_STAGE: 'greeting.not_on_stage',
  NOT_THERE: 'greeting.not_there',
  OTHER_FILE: 'greeting.other_file',
  TOO_MANY: 'greeting.too_many',
  TOO_MANY_TRIES: 'greeting.too_many_tries',
} as const;

export const HOLD_ERROR = {
  ADMISSION_USED: 'hold.admission_used',
  ALREADY_ACTIVE: 'hold.already_active',
  ALREADY_CONFIRMED: 'hold.already_confirmed',
  BATCH_HAS_LAPSED: 'hold.batch_has_lapsed',
  BETWEEN_BATCHES: 'hold.between_batches',
  CHECKOUT_IN_PROGRESS: 'hold.checkout_in_progress',
  DUPLICATE_SEAT: 'hold.duplicate_seat',
  DUPLICATE_SECTION: 'hold.duplicate_section',
  EMPTY: 'hold.empty',
  EVENT_CANCELLED: 'hold.event_cancelled',
  EVENT_NOT_ON_SALE: 'hold.event_not_on_sale',
  EVENT_STARTED: 'hold.event_started',
  EVENT_STOPPED: 'hold.event_stopped',
  EXPIRED: 'hold.expired',
  INVALID_QUANTITY: 'hold.invalid_quantity',
  NOT_ACTIVE: 'hold.not_active',
  NOT_ADMITTED: 'hold.not_admitted',
  NOT_FREE: 'hold.not_free',
  PERSON_LIMIT: 'hold.person_limit',
  PRICE_CHANGED: 'hold.price_changed',
  SALES_ENDED: 'hold.sales_ended',
  SALES_NOT_OPEN: 'hold.sales_not_open',
  SEATS_UNAVAILABLE: 'hold.seats_unavailable',
  SOLD_OUT: 'hold.sold_out',
  TOO_FEW_IN_BATCH: 'hold.too_few_in_batch',
  TOO_MANY_TICKETS: 'hold.too_many_tickets',
  TOO_MANY_UNPAID: 'hold.too_many_unpaid',
  UNKNOWN_SEAT: 'hold.unknown_seat',
  UNKNOWN_SECTION: 'hold.unknown_section',
} as const;

export const IDEMPOTENCY_ERROR = {
  IN_PROGRESS: 'idempotency.in_progress',
} as const;

export const INVENTORY_ERROR = {
  INVALID_CAPACITY: 'inventory.invalid_capacity',
} as const;

export const MAP_ERROR = {
  DRAWN_MEANWHILE: 'map.drawn_meanwhile',
} as const;

export const MEDIA_ERROR = {
  IS_GREETING: 'media.is_greeting',
  NOT_READY: 'media.not_ready',
  OFF: 'media.off',
  STILL_CHECKING: 'media.still_checking',
  TOO_MANY: 'media.too_many',
  VIDEOS_OFF: 'media.videos_off',
  VIDEOS_UNKNOWN: 'media.videos_unknown',
} as const;

export const ORDER_ERROR = {
  PAID_THROUGH_KATAAR: 'order.paid_through_kataar',
} as const;

export const PAYMENTS_ERROR = {
  PROVIDER_REFUSED: 'payments.provider_refused',
  PROVIDER_UNAVAILABLE: 'payments.provider_unavailable',
} as const;

export const PAYOUT_ACCOUNT_ERROR = {
  EXISTS: 'payout_account.exists',
  MISSING: 'payout_account.missing',
  REFUSED: 'payout_account.refused',
} as const;

export const PAYOUTS_ERROR = {
  PROVIDER_UNAVAILABLE: 'payouts.provider_unavailable',
  UNAVAILABLE: 'payouts.unavailable',
} as const;

export const PICTURE_ERROR = {
  REFUSED: 'picture.refused',
} as const;

export const PRICING_ERROR = {
  EMPTY: 'pricing.empty',
  MIXED_CURRENCIES: 'pricing.mixed_currencies',
  OVERFLOW: 'pricing.overflow',
} as const;

export const REPORT_ERROR = {
  PERIOD_INVALID: 'report.period_invalid',
} as const;

export const RETURN_ERROR = {
  EVENT_CANCELLED: 'return.event_cancelled',
  NOT_MOVED: 'return.not_moved',
  PAID_OUTSIDE: 'return.paid_outside',
  TOO_LATE: 'return.too_late',
} as const;

export const ROOM_ERROR = {
  CLOSED: 'room.closed',
  FULL: 'room.full',
  INVALID_REQUEST: 'room.invalid_request',
  NOT_CALLED: 'room.not_called',
  NOT_FOUND: 'room.not_found',
  PASS_REFUSED: 'room.pass_refused',
  PLACE_REFUSED: 'room.place_refused',
  PLACE_USED: 'room.place_used',
  UNAVAILABLE: 'room.unavailable',
} as const;

export const SERIES_ERROR = {
  CANCEL_PASS_FIRST: 'series.cancel_pass_first',
  PASS_CANNOT_FOLLOW: 'series.pass_cannot_follow',
  PASS_CANNOT_MOVE: 'series.pass_cannot_move',
  PASS_HAS_NO_DATES: 'series.pass_has_no_dates',
  PASS_NEEDS_A_DATE: 'series.pass_needs_a_date',
  PASS_TOO_BIG: 'series.pass_too_big',
  PASS_WITHOUT_DATES: 'series.pass_without_dates',
  SAME_START: 'series.same_start',
  TOO_MANY_DATES: 'series.too_many_dates',
  TOO_MANY_SEATS: 'series.too_many_seats',
} as const;

export const SHIELD_ERROR = {
  CHECK_BUSY: 'shield.check_busy',
  CHECK_FAILED: 'shield.check_failed',
} as const;

export const TICKET_ERROR = {
  CANCELLED: 'ticket.cancelled',
} as const;

export const VENUE_ERROR = {
  DUPLICATE_GATE: 'venue.duplicate_gate',
  DUPLICATE_ROW: 'venue.duplicate_row',
  DUPLICATE_SECTION: 'venue.duplicate_section',
  INVALID_CAPACITY: 'venue.invalid_capacity',
  INVALID_PLACEMENT: 'venue.invalid_placement',
  INVALID_ROW_SIZE: 'venue.invalid_row_size',
  MAP_INCOMPLETE: 'venue.map_incomplete',
  NO_SECTIONS: 'venue.no_sections',
  SECTION_NAME_REQUIRED: 'venue.section_name_required',
  SECTION_TWO_GATES: 'venue.section_two_gates',
  SECTION_WITHOUT_ROWS: 'venue.section_without_rows',
  TOO_LARGE: 'venue.too_large',
  UNKNOWN_SECTION: 'venue.unknown_section',
} as const;

export const VIDEO_ERROR = {
  REFUSED: 'video.refused',
} as const;

export const WAIT_ERROR = {
  HAS_PLACES: 'wait.has_places',
  HAS_TICKETS: 'wait.has_tickets',
  NOT_SELLING: 'wait.not_selling',
} as const;

export const WEBHOOK_ERROR = {
  ADDRESS_REFUSED: 'webhook.address_refused',
  INVALID: 'webhook.invalid',
  OFF: 'webhook.off',
  STILL_SENDING: 'webhook.still_sending',
  TOO_MANY: 'webhook.too_many',
  TOO_MANY_WAITING: 'webhook.too_many_waiting',
} as const;

export const WISH_ERROR = {
  OVER: 'wish.over',
  TOO_MANY: 'wish.too_many',
} as const;
