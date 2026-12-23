import { ActionLink } from '@/common/components/text-button';

/** For a settings page opened by its address that the person's role does not cover. */
export const Refused = ({ to }: { to: string }) => (
  <section>
    <h2 className="text-2xl font-bold tracking-[-0.02em]">Your role cannot see {to}</h2>
    <p className="mt-3 text-mute">An owner or admin can change that.</p>
    <ActionLink href="/dashboard/settings">Back to your profile</ActionLink>
  </section>
);
