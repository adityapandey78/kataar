import type { ReactNode } from 'react';

/** The name of an organizer's page, set like everything else on a Kataar poster. */
export const PageTitle = ({ children }: { children: ReactNode }) => {
  return (
    <h1 className="display mb-8 text-[clamp(3.5rem,15vw,4.5rem)] break-words lg:mb-12 lg:text-[6rem]">
      {children}
    </h1>
  );
};
