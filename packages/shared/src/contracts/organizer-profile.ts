/** A buyer has to be told before paying. */
export interface OrganizerProfile {
  legalName: string;
  address: string;
  email: string;
  phone: string | null;
  gstin: string | null;
}
