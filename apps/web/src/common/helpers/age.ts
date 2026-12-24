/** Who may come. Null: nobody was named too young. */
export const ageInWords = (minAge: number | null): string => (minAge === null ? 'All ages' : `From ${minAge} years`);
