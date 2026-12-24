/** Who sells, as a buyer has to be told before paying. */
export interface OrganizerProfile {
  legalName: string;
  address: string;
  email: string;
  phone: string | null;
  /** Their number for goods and services tax. */
  gstin: string | null;
}
