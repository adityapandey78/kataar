/** While Kataar checks an event, its money stays here. What its refunds took is still owed, so the next payout takes it off as ever. */
export const mayLeave = (stopped: boolean, amountMinor: number): boolean =>
  !stopped || amountMinor < 0;
